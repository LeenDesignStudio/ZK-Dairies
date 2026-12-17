var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { t } from '@zk/i18n';
import { PrismaClient } from '@zk/db';
import { formatPaisa } from '@zk/shared';
import { PUSH } from '../providers/tokens.js';
import { pickChannel, prefFor } from '../notify/rules.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { alertLine, balanceFloor, crossedBelow, decidePost, deliveryDrafts, graceMs, lowSince, netCharged, pauseLine, shouldPause, } from './rules.js';
const LOW_TEMPLATE = 'wallet_low_balance';
const LOW_BALANCE_PAISA = 20_000;
const GRACE_DAYS = 1;
const LOCK_SQL = 'SELECT id, balance, "minBalance", "creditLimit", "autoTopUp", "customerId" FROM "Wallet" WHERE id = $1 FOR UPDATE';
const POST_SQL = 'SELECT post_ledger($1, $2, $3::"LedgerType", $4, $5, $6, $7, $8, $9, $10) AS post_ledger';
function requireKey(key) {
    const trimmed = key.trim();
    if (trimmed.length === 0) {
        throw new BadRequestException('Idempotency key is required');
    }
    return trimmed;
}
function positivePaisa(amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new BadRequestException('Amount must be a positive number of paisa');
    }
    return amount;
}
function isShort(error) {
    return error instanceof Error && error.message.includes('Not enough balance');
}
function localeOf(language) {
    return language === 'UR' ? 'ur' : 'en';
}
function lowBalancePref(customer, hasPushToken) {
    const row = customer.notifyPref;
    const overall = {
        push: row?.push ?? true,
        sms: row?.sms ?? true,
        whatsapp: row?.whatsapp ?? true,
        whatsappOptIn: customer.whatsappOptIn,
        hasPushToken,
    };
    return prefFor(overall, row?.topics, 'LOW_BALANCE');
}
let WalletService = class WalletService {
    prisma;
    push;
    whatsapp;
    constructor(prisma, push, whatsapp) {
        this.prisma = prisma;
        this.push = push;
        this.whatsapp = whatsapp;
    }
    credit(input) {
        return this.post({
            customerId: input.customerId,
            amount: positivePaisa(input.amount),
            type: 'TOPUP',
            idempotencyKey: input.idempotencyKey,
            createdBy: input.createdBy,
            now: input.now,
        });
    }
    /** A promo, referral, cashback, or loyalty credit. The same key posts one ledger row. */
    grant(input) {
        return this.post({
            customerId: input.customerId,
            amount: positivePaisa(input.amount),
            type: input.type,
            idempotencyKey: input.idempotencyKey,
            refType: input.refType,
            refId: input.refId,
            createdBy: input.createdBy,
            now: input.now,
        });
    }
    adjust(input) {
        if (!Number.isSafeInteger(input.amount) || input.amount === 0) {
            throw new BadRequestException('Amount cannot be zero');
        }
        return this.post({
            customerId: input.customerId,
            amount: input.amount,
            type: 'ADJUSTMENT',
            idempotencyKey: input.idempotencyKey,
            createdBy: input.createdBy,
            refType: 'approval',
            refId: input.approvalId,
            approvalId: input.approvalId,
        });
    }
    refundToWallet(input) {
        return this.post({
            customerId: input.customerId,
            amount: positivePaisa(input.amount),
            type: 'REFUND',
            idempotencyKey: input.idempotencyKey,
            createdBy: input.createdBy,
            refType: 'approval',
            refId: input.approvalId,
            approvalId: input.approvalId,
        });
    }
    debit(input) {
        return this.post({
            customerId: input.customerId,
            amount: -positivePaisa(input.amount),
            type: 'ADJUSTMENT',
            idempotencyKey: input.idempotencyKey,
            createdBy: input.createdBy,
            now: input.now,
        });
    }
    async reverse(entryId, idempotencyKey, now) {
        const entry = await this.prisma.ledgerEntry.findUnique({ where: { id: entryId }, include: { wallet: true } });
        if (!entry) {
            throw new NotFoundException('Ledger entry not found');
        }
        const key = idempotencyKey === undefined ? `reverse:${entryId}` : requireKey(idempotencyKey);
        return this.post({
            customerId: entry.wallet.customerId,
            amount: -entry.amount,
            type: 'REVERSAL',
            refType: entry.refType,
            refId: entry.refId,
            reversesId: entry.id,
            idempotencyKey: key,
            now,
        });
    }
    async applyDelivery(input) {
        const wallet = await this.requireWallet(input.customerId);
        const zoneMin = await this.zoneMinimum(input.zoneId, input.customerId);
        const now = input.now ?? new Date();
        const outcome = await this.prisma.$transaction(async (tx) => {
            const locked = await this.lock(tx, wallet.id);
            const prior = await tx.ledgerEntry.findMany({ where: { refType: 'Delivery', refId: input.deliveryId } });
            const drafts = deliveryDrafts({
                deliveryId: input.deliveryId,
                status: input.status,
                plannedQty: input.plannedQty,
                deliveredQty: input.deliveredQty,
                unitPrice: input.unitPrice,
                netCharged: netCharged(prior),
            });
            const posted = await this.postDrafts(tx, locked, zoneMin, drafts, 'Delivery', input.deliveryId);
            await tx.delivery.update({
                where: { id: input.deliveryId },
                data: {
                    status: input.status,
                    failureReason: input.status === 'FAILED' ? input.reason : null,
                    ...(input.status === 'DELIVERED' ? { unitPrice: input.unitPrice, qty: input.deliveredQty } : {}),
                },
            });
            return { ...posted, autoTopUp: locked.autoTopUp };
        });
        await this.finish(input.customerId, outcome.previous, outcome.balance, outcome.wrote, outcome.autoTopUp, now);
    }
    async creditUndelivered(deliveryId, now) {
        const delivery = await this.prisma.delivery.findUnique({
            where: { id: deliveryId },
            include: { subscription: true },
        });
        if (!delivery || (delivery.status !== 'MISSED' && delivery.status !== 'FAILED')) {
            return;
        }
        const prior = await this.prisma.ledgerEntry.findMany({ where: { refType: 'Delivery', refId: deliveryId } });
        const due = netCharged(prior);
        if (due <= 0) {
            return;
        }
        await this.post({
            customerId: delivery.subscription.customerId,
            amount: due,
            type: 'CREDIT',
            refType: 'Delivery',
            refId: deliveryId,
            idempotencyKey: `delivery-credit:${deliveryId}`,
            now,
        });
    }
    async confirmOrder(orderId, now) {
        const order = await this.prisma.order.findUnique({ where: { id: orderId } });
        if (!order) {
            throw new NotFoundException('Order not found');
        }
        if (order.status === 'CONFIRMED') {
            return;
        }
        if (order.status !== 'PENDING') {
            throw new BadRequestException('Order cannot be confirmed');
        }
        const zoneMin = await this.zoneMinimum(null, order.customerId);
        const at = now ?? new Date();
        const outcome = await this.prisma.$transaction(async (tx) => {
            const locked = await this.lock(tx, order.walletId);
            const current = await tx.order.findUnique({ where: { id: orderId } });
            if (!current || current.status !== 'PENDING') {
                return null;
            }
            const posted = current.total > 0
                ? await this.postLocked(tx, {
                    walletId: order.walletId,
                    balance: locked.balance,
                    floor: balanceFloor({
                        minBalance: locked.minBalance,
                        zoneMinBalance: zoneMin,
                        creditLimit: locked.creditLimit,
                    }),
                    amount: -current.total,
                    type: 'ORDER_CHARGE',
                    refType: 'Order',
                    refId: orderId,
                    createdBy: null,
                    reversesId: null,
                    idempotencyKey: `order:${orderId}`,
                })
                : { id: '', balance: locked.balance, wrote: false };
            await tx.order.update({ where: { id: orderId }, data: { status: 'CONFIRMED' } });
            return { previous: locked.balance, balance: posted.balance, wrote: posted.wrote, autoTopUp: locked.autoTopUp };
        });
        if (outcome) {
            await this.finish(order.customerId, outcome.previous, outcome.balance, outcome.wrote, outcome.autoTopUp, at);
        }
    }
    async holdDeposit(input) {
        const amount = positivePaisa(input.amount);
        const key = requireKey(input.idempotencyKey);
        const wallet = await this.requireWallet(input.customerId);
        const zoneMin = await this.zoneMinimum(null, input.customerId);
        const now = input.now ?? new Date();
        const outcome = await this.prisma.$transaction(async (tx) => {
            const locked = await this.lock(tx, wallet.id);
            const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
            if (existing) {
                return { previous: locked.balance, balance: locked.balance, wrote: false, autoTopUp: locked.autoTopUp };
            }
            const posted = await this.postLocked(tx, {
                walletId: wallet.id,
                balance: locked.balance,
                floor: balanceFloor({
                    minBalance: locked.minBalance,
                    zoneMinBalance: zoneMin,
                    creditLimit: locked.creditLimit,
                }),
                amount: -amount,
                type: 'DEPOSIT',
                refType: 'Deposit',
                refId: null,
                createdBy: input.createdBy ?? null,
                reversesId: null,
                idempotencyKey: key,
            });
            await tx.deposit.create({ data: { walletId: wallet.id, amount } });
            return { previous: locked.balance, balance: posted.balance, wrote: true, autoTopUp: locked.autoTopUp };
        });
        await this.finish(input.customerId, outcome.previous, outcome.balance, outcome.wrote, outcome.autoTopUp, now);
    }
    async reviewAll(now = new Date()) {
        const wallets = await this.prisma.wallet.findMany({ select: { customerId: true } });
        let changed = 0;
        for (const wallet of wallets) {
            changed += await this.syncPause(wallet.customerId, now);
        }
        return changed;
    }
    async post(input) {
        if (!Number.isSafeInteger(input.amount) || input.amount === 0) {
            throw new BadRequestException('Amount must be a positive number of paisa');
        }
        const key = requireKey(input.idempotencyKey);
        const wallet = await this.requireWallet(input.customerId);
        const zoneMin = await this.zoneMinimum(null, input.customerId);
        const now = input.now ?? new Date();
        const outcome = await this.prisma.$transaction(async (tx) => {
            const locked = await this.lock(tx, wallet.id);
            if (input.reversesId) {
                const prior = await tx.ledgerEntry.findFirst({ where: { reversesId: input.reversesId } });
                if (prior) {
                    return { id: prior.id, previous: locked.balance, balance: locked.balance, wrote: false, autoTopUp: locked.autoTopUp };
                }
            }
            const posted = await this.postLocked(tx, {
                walletId: wallet.id,
                balance: locked.balance,
                floor: balanceFloor({
                    minBalance: locked.minBalance,
                    zoneMinBalance: zoneMin,
                    creditLimit: locked.creditLimit,
                }),
                amount: input.amount,
                type: input.type,
                refType: input.refType ?? null,
                refId: input.refId ?? null,
                createdBy: input.createdBy ?? null,
                reversesId: input.reversesId ?? null,
                approvalId: input.approvalId ?? null,
                idempotencyKey: key,
            });
            return { ...posted, previous: locked.balance, autoTopUp: locked.autoTopUp };
        });
        await this.finish(input.customerId, outcome.previous, outcome.balance, outcome.wrote, outcome.autoTopUp, now);
        return { id: outcome.id, balance: outcome.balance };
    }
    async postDrafts(tx, locked, zoneMin, drafts, refType, refId) {
        let balance = locked.balance;
        let wrote = false;
        const floor = balanceFloor({
            minBalance: locked.minBalance,
            zoneMinBalance: zoneMin,
            creditLimit: locked.creditLimit,
        });
        for (const draft of drafts) {
            const posted = await this.postLocked(tx, {
                walletId: locked.id,
                balance,
                floor,
                amount: draft.amount,
                type: draft.type,
                refType,
                refId,
                createdBy: null,
                reversesId: null,
                approvalId: null,
                idempotencyKey: draft.key,
            });
            balance = posted.balance;
            wrote = wrote || posted.wrote;
        }
        return { previous: locked.balance, balance, wrote };
    }
    /** Floor is taken from the locked row. post_ledger checks that same floor under the row lock. */
    async postLocked(tx, input) {
        const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (existing) {
            return { id: existing.id, balance: input.balance, wrote: false };
        }
        const decision = decidePost({ balance: input.balance, amount: input.amount, floor: input.floor });
        if (!decision.ok) {
            throw new BadRequestException('Not enough balance');
        }
        let entryId;
        try {
            const rows = await tx.$queryRawUnsafe(POST_SQL, input.walletId, input.amount, input.type, input.refType, input.refId, input.createdBy, input.approvalId ?? null, input.reversesId, input.idempotencyKey, input.floor);
            const id = rows[0]?.post_ledger;
            if (!id) {
                throw new Error('Ledger post did not return an id');
            }
            entryId = id;
        }
        catch (error) {
            if (isShort(error)) {
                throw new BadRequestException('Not enough balance');
            }
            throw error;
        }
        return { id: entryId, balance: decision.balance, wrote: true };
    }
    async lock(tx, walletId) {
        const rows = await tx.$queryRawUnsafe(LOCK_SQL, walletId);
        const row = rows[0];
        if (!row) {
            throw new NotFoundException('Wallet not found');
        }
        return row;
    }
    async requireWallet(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        return wallet;
    }
    async zoneMinimum(zoneId, customerId) {
        if (zoneId) {
            const zone = await this.prisma.zone.findUnique({ where: { id: zoneId } });
            return zone?.minBalance ?? 0;
        }
        const addresses = await this.prisma.address.findMany({ where: { customerId }, include: { zone: true } });
        return addresses.reduce((highest, row) => Math.max(highest, row.zone.minBalance), 0);
    }
    async finish(customerId, previous, next, wrote, autoTopUp, now) {
        if (wrote && next < previous) {
            const [wallet, businessLine] = await Promise.all([
                this.prisma.wallet.findUnique({ where: { customerId } }),
                this.settingNumber('wallet.lowBalancePaisa', LOW_BALANCE_PAISA),
            ]);
            if (crossedBelow(previous, next, alertLine(wallet, businessLine))) {
                await this.alertLow({ customerId, balance: next, topUp: autoTopUp ? { amount: wallet?.autoTopUpAmount ?? null } : null, now });
            }
        }
        await this.syncPause(customerId, now);
    }
    async alertLow(input) {
        try {
            const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId }, include: { notifyPref: true } });
            if (!customer) {
                return;
            }
            const locale = localeOf(customer.language);
            const body = this.alertBody(locale, input.balance, input.topUp);
            const title = t(locale, 'wallet.lowTitle');
            const tokens = await this.prisma.deviceToken.findMany({ where: { customerId: input.customerId } });
            const pref = lowBalancePref(customer, tokens.length > 0);
            let channel = null;
            if (pref.push && (await this.sendPush(tokens, title, body))) {
                channel = 'PUSH';
            }
            if (pref.whatsapp && pref.whatsappOptIn && (await this.sendWhatsApp(customer.phone, locale, body, input.balance, input.now))) {
                channel ??= 'WHATSAPP';
            }
            // Nothing reached the customer yet: the notification job retries it, unless every channel is switched off.
            const waiting = channel ? null : pickChannel(pref);
            await this.prisma.notification.create({
                data: {
                    customerId: input.customerId,
                    event: 'LOW_BALANCE',
                    channel: channel ?? waiting,
                    title,
                    body,
                    status: channel ? 'SENT' : waiting ? 'QUEUED' : 'FAILED',
                },
            });
        }
        catch (error) {
            console.error(`Wallet alert: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async sendPush(tokens, title, body) {
        let delivered = false;
        for (const device of tokens) {
            try {
                await this.push.send({ token: device.token, title, body });
                delivered = true;
            }
            catch (error) {
                console.error(`Wallet push: ${error instanceof Error ? error.message : 'failed'}`);
            }
        }
        return delivered;
    }
    alertBody(locale, balance, topUp) {
        const text = `${t(locale, 'wallet.lowBody')} ${formatPaisa(balance, locale)}`;
        if (!topUp) {
            return text;
        }
        const chosen = topUp.amount ? ` ${t(locale, 'wallet.topUpChosen').replace('{amount}', formatPaisa(topUp.amount, locale))}` : '';
        return `${text} ${t(locale, 'wallet.topUpReminder')}${chosen}`;
    }
    async sendWhatsApp(phone, locale, body, balance, now) {
        const text = { kind: 'text', to: phone, body };
        try {
            await this.whatsapp.send(text, now);
            return true;
        }
        catch {
            const template = {
                kind: 'template',
                to: phone,
                name: LOW_TEMPLATE,
                language: locale,
                variables: [formatPaisa(balance, locale)],
            };
            try {
                await this.whatsapp.send(template, now);
                return true;
            }
            catch (error) {
                console.error(`Wallet WhatsApp: ${error instanceof Error ? error.message : 'failed'}`);
                return false;
            }
        }
    }
    async syncPause(customerId, now) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        if (!wallet) {
            return 0;
        }
        const entries = await this.prisma.ledgerEntry.findMany({ where: { walletId: wallet.id } });
        const line = pauseLine(wallet.creditLimit);
        const timed = entries.map((entry) => ({ amount: entry.amount, at: entry.createdAt.getTime() }));
        const opening = wallet.balance - timed.reduce((sum, entry) => sum + entry.amount, 0);
        const since = lowSince(timed, line, opening);
        const graceDays = await this.settingNumber('wallet.graceDays', GRACE_DAYS);
        const pause = shouldPause(since, now.getTime(), graceMs(graceDays));
        const above = wallet.balance > line;
        const subscriptions = await this.prisma.subscription.findMany({
            where: { customerId, status: { in: ['ACTIVE', 'PAUSED'] } },
            include: { changes: { orderBy: { createdAt: 'desc' }, take: 1 } },
        });
        let changed = 0;
        for (const subscription of subscriptions) {
            const latest = subscription.changes[0];
            if (pause && subscription.status === 'ACTIVE') {
                await this.prisma.subscription.update({ where: { id: subscription.id }, data: { status: 'PAUSED' } });
                await this.prisma.subscriptionChange.create({
                    data: {
                        subscriptionId: subscription.id,
                        qtyPerDay: subscription.qtyPerDay,
                        slot: subscription.slot,
                        status: 'PAUSED',
                        source: 'WALLET',
                    },
                });
                changed += 1;
            }
            else if (above && subscription.status === 'PAUSED' && latest?.source === 'WALLET') {
                await this.prisma.subscription.update({ where: { id: subscription.id }, data: { status: 'ACTIVE' } });
                await this.prisma.subscriptionChange.create({
                    data: {
                        subscriptionId: subscription.id,
                        qtyPerDay: subscription.qtyPerDay,
                        slot: subscription.slot,
                        status: 'ACTIVE',
                        source: 'WALLET',
                    },
                });
                changed += 1;
            }
        }
        return changed;
    }
    async settingNumber(key, fallback) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        return typeof row?.value === 'number' && Number.isSafeInteger(row.value) ? row.value : fallback;
    }
};
WalletService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(PUSH)),
    __param(2, Inject(forwardRef(() => WhatsAppOutbound))),
    __metadata("design:paramtypes", [PrismaClient, Object, WhatsAppOutbound])
], WalletService);
export { WalletService };
//# sourceMappingURL=wallet.service.js.map