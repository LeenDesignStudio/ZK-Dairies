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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { formatPaisa } from '@zk/shared';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { BillingService } from '../billing/billing.service.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { loadEnv } from '../env.js';
import { parseBody } from '../parse.js';
import { toPdf } from '../reports/sheet.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { TopUpService } from '../topups/topup.service.js';
import { dayStart, daysOfMilk, monthRange } from './rules.js';
const PAGE = 30;
/** Same default as the wallet alert. */
const LOW_BALANCE_PAISA = 20_000;
const REWARD_TYPES = ['PROMO', 'REFERRAL', 'CASHBACK', 'LOYALTY'];
const LINK_SECONDS = 5 * 60;
const autoSchema = z.object({
    autoTopUp: z.boolean(),
    autoTopUpAmount: z.number().int().positive().max(100_000_000).nullable().optional(),
    autoTopUpBelow: z.number().int().positive().max(100_000_000).nullable().optional(),
    autoTopUpMethod: z.enum(['jazzcash', 'easypaisa', 'card']).nullable().optional(),
});
const linkSchema = z.object({ kind: z.enum(['invoice', 'statement', 'receipt']), id: z.string().min(1).max(60) });
const promoSchema = z.object({ code: z.string().trim().min(3).max(20), amount: z.number().int().positive().max(100_000_000) });
let MoneyService = class MoneyService {
    prisma;
    customers;
    topups;
    rewards;
    billing;
    key = new TextEncoder().encode(loadEnv().JWT_ACCESS_SECRET);
    constructor(prisma, customers, topups, rewards, billing) {
        this.prisma = prisma;
        this.customers = customers;
        this.topups = topups;
        this.rewards = rewards;
        this.billing = billing;
    }
    async wallet(header) {
        const customerId = await this.customers.customerId(header);
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId }, include: { deposits: { select: { amount: true } } } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        const [plans, rewards, friends, alertBelow, title, name, iban] = await Promise.all([
            this.prisma.subscription.findMany({ where: { customerId, status: { in: ['ACTIVE', 'PAUSED'] } }, include: { product: true, changes: { orderBy: { createdAt: 'desc' }, take: 1 } } }),
            this.prisma.ledgerEntry.aggregate({ where: { walletId: wallet.id, type: { in: [...REWARD_TYPES] } }, _sum: { amount: true } }),
            this.prisma.referral.count({ where: { referrerId: customerId, rewardedAt: { not: null } } }),
            this.prisma.setting.findUnique({ where: { key: 'wallet.lowBalancePaisa' } }),
            this.text('bank.title'),
            this.text('bank.name'),
            this.text('bank.iban'),
        ]);
        return {
            balance: wallet.balance,
            minBalance: wallet.minBalance,
            creditLimit: wallet.creditLimit,
            alertBelow: typeof alertBelow?.value === 'number' ? alertBelow.value : LOW_BALANCE_PAISA,
            onHold: plans.some((plan) => plan.status === 'PAUSED' && plan.changes[0]?.source === 'WALLET'),
            daysLeft: daysOfMilk(wallet.balance, plans.map((plan) => ({ price: plan.product.price, qtyPerDay: plan.qtyPerDay, days: plan.days }))),
            autoTopUp: wallet.autoTopUp,
            autoTopUpAmount: wallet.autoTopUpAmount,
            autoTopUpBelow: wallet.autoTopUpBelow,
            autoTopUpMethod: wallet.autoTopUpMethod,
            rewards: rewards._sum.amount ?? 0,
            friends,
            deposit: wallet.deposits.reduce((sum, row) => sum + row.amount, 0),
            bank: name && iban ? { title: title ?? '', name, iban } : null,
        };
    }
    async setAutoTopUp(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(autoSchema, body);
        if (input.autoTopUp && !input.autoTopUpAmount) {
            throw new BadRequestException('Choose an amount to remind you');
        }
        const saved = await this.prisma.wallet.updateMany({
            where: { customerId },
            data: {
                autoTopUp: input.autoTopUp,
                ...(input.autoTopUpAmount ? { autoTopUpAmount: input.autoTopUpAmount } : {}),
                ...(input.autoTopUpBelow ? { autoTopUpBelow: input.autoTopUpBelow } : {}),
                ...(input.autoTopUpMethod ? { autoTopUpMethod: input.autoTopUpMethod } : {}),
            },
        });
        if (saved.count === 0) {
            throw new NotFoundException('Wallet not found');
        }
        return { autoTopUp: input.autoTopUp };
    }
    async transactions(header, kind, before) {
        const wallet = await this.walletOf(await this.customers.customerId(header));
        const at = before ? new Date(before) : null;
        const rows = await this.prisma.ledgerEntry.findMany({
            where: {
                walletId: wallet.id,
                ...(kind === 'credit' ? { amount: { gt: 0 } } : kind === 'debit' ? { amount: { lt: 0 } } : {}),
                ...(at && !Number.isNaN(at.getTime()) ? { createdAt: { lt: at } } : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: PAGE + 1,
        });
        const page = rows.slice(0, PAGE);
        return { items: await this.describe(page), next: rows.length > PAGE ? (page.at(-1)?.createdAt.toISOString() ?? null) : null };
    }
    /** Also asks the gateway, so the app can wait on this after the customer pays. */
    async topUp(header, id) {
        const customerId = await this.customers.customerId(header);
        const own = await this.prisma.topUp.findFirst({ where: { id, wallet: { customerId } }, select: { status: true, gateway: true } });
        if (!own) {
            throw new NotFoundException('Top-up not found');
        }
        if (own.status === 'PENDING' && own.gateway !== 'bank') {
            await this.topups.refresh(id).catch((error) => console.error(`Top-up check: ${error instanceof Error ? error.message : 'failed'}`));
        }
        return this.receipt(id);
    }
    async statements(header, now = new Date()) {
        const wallet = await this.walletOf(await this.customers.customerId(header));
        const rows = await this.prisma.ledgerEntry.findMany({ where: { walletId: wallet.id }, orderBy: { createdAt: 'desc' }, select: { amount: true, type: true, createdAt: true } });
        const current = monthOf(now);
        const months = new Map();
        for (const row of rows) {
            const month = monthOf(row.createdAt);
            const sum = months.get(month) ?? { deliveries: 0, charged: 0 };
            if (row.type === 'DELIVERY_CHARGE') {
                sum.deliveries += 1;
            }
            if (row.amount < 0) {
                sum.charged -= row.amount;
            }
            months.set(month, sum);
        }
        return [...months].slice(0, 12).map(([month, sum]) => {
            const range = monthRange(month) ?? { from: month, to: month };
            return { month, ...range, current: month === current, ...sum };
        });
    }
    /** A short-lived address the phone's browser can open, because a browser cannot send the sign-in header. */
    async link(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(linkSchema, body);
        await this.file(customerId, input.kind, input.id);
        const token = await new SignJWT({ kind: input.kind, id: input.id })
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(customerId)
            .setAudience('customer-file')
            .setExpirationTime(Math.floor(Date.now() / 1000) + LINK_SECONDS)
            .sign(this.key);
        return { path: `/files/${token}` };
    }
    async openLink(token) {
        try {
            const { payload } = await jwtVerify(token, this.key, { audience: 'customer-file' });
            const input = linkSchema.parse({ kind: payload.kind, id: payload.id });
            return { name: `${input.kind}-${input.id}.pdf`, body: await this.file(String(payload.sub), input.kind, input.id) };
        }
        catch {
            throw new NotFoundException('This link has expired');
        }
    }
    async referral(header) {
        const customerId = await this.customers.customerId(header);
        const [{ code }, settings, joined, pending, earned] = await Promise.all([
            this.rewards.issue(header),
            this.rewards.settings(),
            this.prisma.referral.count({ where: { referrerId: customerId, refereeId: { not: null } } }),
            this.prisma.referral.count({ where: { referrerId: customerId, refereeId: { not: null }, rewardedAt: null } }),
            this.prisma.ledgerEntry.aggregate({ where: { wallet: { customerId }, type: 'REFERRAL' }, _sum: { amount: true } }),
        ]);
        return { code, reward: settings.referralPaisa, joined, pending, earned: earned._sum.amount ?? 0 };
    }
    async checkPromo(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(promoSchema, body);
        const code = await this.rewards.checkCode(customerId, input.code, input.amount);
        const promo = await this.prisma.promoCode.findUniqueOrThrow({ where: { code } });
        return { code, kind: promo.kind, amount: promo.amount, maxCredit: promo.maxCredit, minTopUp: promo.minTopUp };
    }
    /** Links the app shows only once staff have filled them in under settings. */
    async contact() {
        const [phone, whatsapp, privacyUrl, termsUrl] = await Promise.all(['support.phone', 'support.whatsapp', 'legal.privacyUrl', 'legal.termsUrl'].map((key) => this.text(key)));
        return { phone: phone ?? null, whatsapp: whatsapp ?? null, privacyUrl: privacyUrl ?? null, termsUrl: termsUrl ?? null };
    }
    async receipt(id) {
        const row = await this.prisma.topUp.findUniqueOrThrow({ where: { id }, include: { wallet: true } });
        const entry = row.gatewayRef ? await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey: `topup:${row.gatewayRef}` } }) : null;
        const promo = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey: `promo:${id}` } });
        const later = entry ? await this.prisma.ledgerEntry.aggregate({ where: { walletId: row.walletId, createdAt: { gt: (promo ?? entry).createdAt } }, _sum: { amount: true } }) : null;
        return {
            id: row.id,
            status: row.status,
            amount: row.amount,
            gateway: row.gateway,
            reference: row.gateway === 'bank' ? (row.reference ?? '') : (row.gatewayRef ?? ''),
            at: (entry?.createdAt ?? row.createdAt).toISOString(),
            promo: row.promoCode ? { code: row.promoCode, credit: promo?.amount ?? 0 } : null,
            balanceAfter: entry ? row.wallet.balance - (later?._sum.amount ?? 0) : null,
        };
    }
    async file(customerId, kind, id) {
        if (kind === 'invoice') {
            const invoice = await this.prisma.invoice.findFirst({ where: { id, customerId }, select: { id: true } });
            if (!invoice) {
                throw new NotFoundException('Not found');
            }
            return this.billing.pdf(id);
        }
        if (kind === 'receipt') {
            const own = await this.prisma.topUp.findFirst({ where: { id, status: 'CONFIRMED', wallet: { customerId } }, select: { id: true } });
            if (!own) {
                throw new NotFoundException('Not found');
            }
            const row = await this.receipt(id);
            return toPdf('ZK Premier Dairies - Receipt', ['Item', 'Value'], [
                ['Amount', plain(row.amount)],
                ['Method', row.gateway],
                ['Reference', row.reference],
                ['Date', stamp(new Date(row.at))],
                ...(row.promo && row.promo.credit > 0 ? [['Promo', `${row.promo.code} + ${plain(row.promo.credit)}`]] : []),
                ...(row.balanceAfter === null ? [] : [['Balance after', plain(row.balanceAfter)]]),
            ]);
        }
        const range = monthRange(id);
        if (!range) {
            throw new NotFoundException('Not found');
        }
        const wallet = await this.walletOf(customerId);
        const end = new Date(dayStart(range.to).getTime() + 24 * 60 * 60 * 1000);
        const rows = await this.prisma.ledgerEntry.findMany({
            where: { walletId: wallet.id, createdAt: { gte: dayStart(range.from), lt: end } },
            orderBy: { createdAt: 'asc' },
        });
        const items = await this.describe(rows);
        const total = rows.reduce((sum, row) => sum + row.amount, 0);
        return toPdf(`ZK Premier Dairies - Statement ${id}`, ['Date', 'Type', 'Details', 'Amount'], [
            ...items.map((item) => [stamp(new Date(item.at)), item.type, item.qty ? `${item.qty} x ${item.detail}` : item.detail, plain(item.amount)]),
            ['', '', 'Net change', plain(total)],
        ]);
    }
    async describe(rows) {
        const refs = (type) => rows.flatMap((row) => (row.refType === type && row.refId ? [row.refId] : []));
        const keys = rows.flatMap((row) => (row.type === 'TOPUP' && row.idempotencyKey?.startsWith('topup:') ? [row.idempotencyKey.slice('topup:'.length)] : []));
        const [deliveries, orders, topups, referrals] = await Promise.all([
            this.prisma.delivery.findMany({ where: { id: { in: refs('Delivery') } }, include: { subscription: { include: { product: true } } } }),
            this.prisma.order.findMany({ where: { id: { in: refs('Order') } }, include: { lines: { include: { product: true } } } }),
            this.prisma.topUp.findMany({ where: { gatewayRef: { in: keys } } }),
            this.prisma.referral.findMany({ where: { id: { in: refs('Referral') } }, include: { referee: { select: { name: true } } } }),
        ]);
        const stop = new Map(deliveries.map((row) => [row.id, row]));
        const order = new Map(orders.map((row) => [row.id, row]));
        const topup = new Map(topups.map((row) => [row.gatewayRef, row]));
        const friend = new Map(referrals.map((row) => [row.id, row.referee?.name.split(' ')[0] ?? '']));
        return rows.map((row) => {
            const delivery = row.refType === 'Delivery' ? stop.get(row.refId ?? '') : undefined;
            const lines = row.refType === 'Order' ? order.get(row.refId ?? '')?.lines : undefined;
            const paid = row.type === 'TOPUP' ? topup.get(row.idempotencyKey?.slice('topup:'.length) ?? '') : undefined;
            return {
                id: row.id,
                type: row.type,
                amount: row.amount,
                at: row.createdAt.toISOString(),
                detail: delivery
                    ? `${delivery.subscription.product.name} ${delivery.subscription.product.unit}`
                    : lines
                        ? lines.map((line) => `${line.product.name} ${line.product.unit}`).join(', ')
                        : (paid?.gateway ?? friend.get(row.refId ?? '') ?? ''),
                qty: delivery?.qty ?? null,
                topUpId: paid?.id ?? null,
            };
        });
    }
    async text(key) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        return typeof row?.value === 'string' && row.value.trim().length > 0 ? row.value.trim() : null;
    }
    async walletOf(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        return wallet;
    }
};
MoneyService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(CustomerAuthService)),
    __param(2, Inject(TopUpService)),
    __param(3, Inject(RewardsService)),
    __param(4, Inject(BillingService)),
    __metadata("design:paramtypes", [PrismaClient,
        CustomerAuthService,
        TopUpService,
        RewardsService,
        BillingService])
], MoneyService);
export { MoneyService };
/** The PDF font has no non-breaking space. */
function plain(amount) {
    return formatPaisa(amount).replace('\u00a0', ' ');
}
function monthOf(at) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' }).format(at).slice(0, 7);
}
function stamp(at) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at);
}
//# sourceMappingURL=money.service.js.map