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
import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { balanceDue } from '../customers/balance.js';
import { MAPS, STORAGE } from '../providers/tokens.js';
import { closuresFrom, slotSettings } from '../schedule/closures.js';
import { slaDueAt } from '../support/handoff.js';
import { WalletService } from '../wallet/wallet.service.js';
import { addIsoDays } from './cutoff.js';
import { isOpen } from './plan-change.js';
const HISTORY_DAYS = 14;
const INVOICES = 20;
const FRESH_LOCATION_MS = 15 * 60 * 1000;
const CHANGEABLE = ['SCHEDULED', 'SKIPPED'];
/** Where staff keep the account a customer transfers to. */
const BANK_SETTINGS = ['bank.name', 'bank.title', 'bank.iban'];
/** Bank, account title, and IBAN on one line. Without an IBAN there is nothing to transfer to. */
function bankLine(rows) {
    const text = (key) => {
        const value = rows.find((row) => row.key === key)?.value;
        return typeof value === 'string' ? value.trim() : '';
    };
    const parts = BANK_SETTINGS.map(text).filter((part) => part.length > 0);
    return text('bank.iban').length > 0 ? parts.join(', ') : null;
}
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function iso(value) {
    return value.toISOString().slice(0, 10);
}
function slotOf(value) {
    return value === 'EVENING' ? 'EVENING' : 'MORNING';
}
const accountInclude = {
    wallet: { select: { balance: true } },
    subscriptions: {
        where: { status: { in: ['ACTIVE', 'PAUSED'] } },
        orderBy: { createdAt: 'asc' },
        include: {
            product: true,
            address: { include: { zone: true } },
            pauses: true,
            changes: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
    },
    invoices: { orderBy: { periodStart: 'desc' }, include: { lines: true } },
    payments: { orderBy: { createdAt: 'desc' } },
};
let PrismaSelfStore = class PrismaSelfStore {
    prisma;
    wallet;
    maps;
    storage;
    constructor(prisma, wallet, maps, storage) {
        this.prisma = prisma;
        this.wallet = wallet;
        this.maps = maps;
        this.storage = storage;
    }
    async changeCutoff() {
        const row = await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } });
        if (!row || typeof row.value !== 'string') {
            throw new Error('cutoff.changes is not a time');
        }
        return row.value;
    }
    async account(phone) {
        const customer = await this.prisma.customer.findUnique({ where: { phone }, include: accountInclude });
        if (!customer) {
            return null;
        }
        const today = businessDateIso(new Date());
        const from = asDate(addIsoDays(today, -HISTORY_DAYS));
        const ids = customer.subscriptions.map((row) => row.id);
        const [deliveries, changes, closed, bank, missed, hours] = await Promise.all([
            this.prisma.delivery.findMany({ where: { subscriptionId: { in: ids }, date: { gte: from } } }),
            this.prisma.dayChange.findMany({ where: { subscriptionId: { in: ids }, date: { gte: asDate(today) } } }),
            closuresFrom(this.prisma, today),
            this.prisma.setting.findMany({ where: { key: { in: BANK_SETTINGS } } }),
            this.missedByInvoice(customer),
            slotSettings(this.prisma),
        ]);
        const plans = customer.subscriptions.map((row) => ({
            id: row.id,
            product: row.product.name,
            unit: row.product.unit,
            qtyPerDay: row.qtyPerDay,
            slot: slotOf(row.slot),
            status: row.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
            startDate: iso(row.startDate),
            days: row.days,
            zoneId: row.address.zoneId,
            zoneSlots: row.address.zone.slots.map(slotOf),
            closures: closed,
            deliveries: deliveries.filter((item) => item.subscriptionId === row.id).map(snapOf),
            pauses: row.pauses.map((pause) => ({ id: pause.id, fromDate: iso(pause.fromDate), toDate: iso(pause.toDate) })),
            dayQty: Object.fromEntries(changes.filter((item) => item.subscriptionId === row.id).map((item) => [iso(item.date), item.qty])),
            heldByWallet: row.status === 'PAUSED' && row.changes[0]?.source === 'WALLET',
        }));
        return {
            customerId: customer.id,
            name: customer.name,
            language: customer.language,
            hours,
            plans,
            invoices: invoicesOf(customer, missed),
            payments: customer.payments
                .filter((row) => row.status === 'CONFIRMED')
                .slice(0, INVOICES)
                .map((row) => ({ number: row.number, amount: row.amount, date: businessDateIso(row.createdAt) })),
            balance: balanceDue(customer.invoices.map((row) => ({ id: row.id, status: row.status, total: row.total, carried: row.carriedAt !== null })), customer.payments),
            wallet: customer.billingMode === 'WALLET' ? (customer.wallet?.balance ?? 0) : null,
            bankDetails: bankLine(bank),
        };
    }
    async savePlan(before, after) {
        await this.prisma.$transaction(async (tx) => {
            await this.savePauses(tx, before, after);
            await this.saveDayQuantities(tx, before, after);
            await this.saveDeliveries(tx, before, after);
            if (before.qtyPerDay !== after.qtyPerDay || before.slot !== after.slot || before.status !== after.status) {
                const data = { qtyPerDay: after.qtyPerDay, slot: after.slot, status: after.status };
                await tx.subscription.update({ where: { id: after.id }, data });
                await tx.subscriptionChange.create({ data: { ...data, subscriptionId: after.id, source: 'WHATSAPP' } });
            }
        });
        for (const delivery of after.deliveries) {
            const was = before.deliveries.find((row) => row.id === delivery.id)?.status;
            if (delivery.status === 'MISSED' && was !== 'MISSED') {
                await this.wallet.creditUndelivered(delivery.id);
            }
        }
    }
    async openTicket(input) {
        const existing = await this.prisma.ticket.findFirst({
            where: {
                customerId: input.customerId,
                status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] },
                ...(input.deliveryId ? { deliveryId: input.deliveryId } : { subject: input.subject }),
            },
            orderBy: { createdAt: 'desc' },
        });
        if (existing) {
            if (!input.deliveryId) {
                await this.prisma.ticketMessage.create({ data: { ticketId: existing.id, body: input.body, internal: false } });
            }
            return { number: existing.number, created: false };
        }
        const setting = await this.prisma.setting.findUnique({ where: { key: 'ticket.slaHours' } });
        const hours = typeof setting?.value === 'number' ? setting.value : 24;
        const ticket = await this.prisma.ticket.create({
            data: {
                customerId: input.customerId,
                subject: input.subject,
                category: input.category,
                priority: input.priority,
                deliveryId: input.deliveryId ?? null,
                slaDueAt: slaDueAt(hours, new Date()),
                messages: { create: { body: input.body, internal: false } },
            },
        });
        return { number: ticket.number, created: true };
    }
    async saveCancelReason(planId, reason) {
        await this.prisma.subscription.update({ where: { id: planId }, data: { cancelReason: reason } });
    }
    async setHandoff(customerId) {
        const existing = await this.prisma.conversation.findFirst({ where: { customerId }, orderBy: { createdAt: 'desc' } });
        if (!existing) {
            await this.prisma.conversation.create({ data: { customerId, handoffState: 'HUMAN' } });
            return;
        }
        await this.prisma.conversation.update({ where: { id: existing.id }, data: { handoffState: 'HUMAN' } });
    }
    async handoff(phone) {
        const customer = await this.prisma.customer.findUnique({
            where: { phone },
            include: { conversations: { orderBy: { createdAt: 'desc' }, take: 1 } },
        });
        return customer?.conversations[0]?.handoffState === 'HUMAN' ? 'HUMAN' : 'BOT';
    }
    async recent(phone, messageId) {
        const conversation = { customer: { phone } };
        const [outbound, inbound] = await Promise.all([
            this.prisma.message.findFirst({ where: { conversation, direction: 'OUTBOUND' }, orderBy: { createdAt: 'desc' } }),
            this.prisma.message.findFirst({
                where: { conversation, direction: 'INBOUND', NOT: { providerMessageId: messageId } },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        return { lastOutbound: outbound?.body ?? null, previousInbound: inbound?.body ?? null };
    }
    /** A time is given only when this stop is next, because the estimate is a straight run to the door. */
    async arrival(deliveryId, now) {
        const row = await this.prisma.delivery.findUnique({
            where: { id: deliveryId },
            include: { stop: true, subscription: { include: { address: true } } },
        });
        if (!row?.stop || !row.riderId) {
            return null;
        }
        const stopsBefore = await this.prisma.routeStop.count({
            where: { routeId: row.stop.routeId, position: { lt: row.stop.position }, delivery: { status: { in: ['OUT', 'SCHEDULED'] } } },
        });
        const ping = await this.prisma.riderLocation.findFirst({ where: { riderId: row.riderId }, orderBy: { recordedAt: 'desc' } });
        if (stopsBefore > 0 || !ping || now.getTime() - ping.recordedAt.getTime() > FRESH_LOCATION_MS) {
            return { stopsBefore, at: null };
        }
        const { address } = row.subscription;
        try {
            const estimate = await this.maps.eta({
                origin: { lat: ping.lat.toString(), lng: ping.lng.toString() },
                destination: { lat: address.lat.toString(), lng: address.lng.toString() },
            });
            return { stopsBefore, at: estimate ? new Date(now.getTime() + estimate.seconds * 1000) : null };
        }
        catch {
            return { stopsBefore, at: null };
        }
    }
    async invoiceLink(invoiceId) {
        const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId }, select: { storageKey: true } });
        return invoice?.storageKey ? this.webLink(invoice.storageKey) : null;
    }
    async attachProof(input) {
        const existing = await this.prisma.payment.findFirst({ where: { customerId: input.customerId, proofFileId: input.proofKey } });
        if (existing) {
            return;
        }
        await this.prisma.payment.create({
            data: {
                customerId: input.customerId,
                invoiceId: input.invoiceId,
                method: 'BANK_TRANSFER',
                amount: input.amount,
                status: 'PENDING',
                proofFileId: input.proofKey,
            },
        });
    }
    /** A signed address the customer can open, or null when files are not kept on a web store. */
    async webLink(key) {
        try {
            const url = await this.storage.signedUrl(key);
            return /^https?:\/\//.test(url) ? url : null;
        }
        catch {
            return null;
        }
    }
    async savePauses(tx, before, after) {
        const kept = new Set(after.pauses.map((pause) => pause.id));
        const dropped = before.pauses.filter((pause) => !kept.has(pause.id)).map((pause) => pause.id);
        if (dropped.length > 0) {
            await tx.pause.deleteMany({ where: { id: { in: dropped } } });
        }
        for (const pause of after.pauses) {
            const data = { fromDate: asDate(pause.fromDate), toDate: asDate(pause.toDate) };
            const old = before.pauses.find((row) => row.id === pause.id);
            if (!old) {
                const reason = pause.fromDate === pause.toDate ? 'skip' : isOpen(pause) ? 'open' : 'vacation';
                await tx.pause.create({ data: { ...data, subscriptionId: after.id, reason } });
            }
            else if (old.fromDate !== pause.fromDate || old.toDate !== pause.toDate) {
                await tx.pause.update({ where: { id: pause.id }, data });
            }
        }
    }
    async saveDayQuantities(tx, before, after) {
        const dropped = Object.keys(before.dayQty).filter((date) => after.dayQty[date] === undefined);
        if (dropped.length > 0) {
            await tx.dayChange.deleteMany({ where: { subscriptionId: after.id, date: { in: dropped.map(asDate) } } });
        }
        for (const [date, qty] of Object.entries(after.dayQty)) {
            if (before.dayQty[date] === qty) {
                continue;
            }
            await tx.dayChange.upsert({
                where: { subscriptionId_date: { subscriptionId: after.id, date: asDate(date) } },
                create: { subscriptionId: after.id, date: asDate(date), qty, source: 'WHATSAPP' },
                update: { qty, source: 'WHATSAPP' },
            });
        }
    }
    async saveDeliveries(tx, before, after) {
        for (const delivery of after.deliveries) {
            const old = before.deliveries.find((row) => row.id === delivery.id);
            const data = { slot: delivery.slot, qty: delivery.qty, status: delivery.status };
            if (!old) {
                const date = asDate(delivery.date);
                await tx.delivery.upsert({
                    where: { subscriptionId_date_slot: { subscriptionId: after.id, date, slot: delivery.slot } },
                    create: { ...data, subscriptionId: after.id, date, zoneId: after.zoneId },
                    update: {},
                });
            }
            else if (old.slot !== delivery.slot || old.qty !== delivery.qty || old.status !== delivery.status) {
                // The rider may have left since this was read, so a day that moved on is not rewritten.
                await tx.delivery.updateMany({ where: { id: delivery.id, status: { in: [...CHANGEABLE] } }, data });
            }
        }
    }
    async missedByInvoice(customer) {
        const recent = customer.invoices.slice(0, INVOICES);
        const first = recent[recent.length - 1];
        if (!first) {
            return new Map();
        }
        const rows = await this.prisma.delivery.findMany({
            where: { status: { in: ['MISSED', 'FAILED'] }, date: { gte: first.periodStart }, subscription: { customerId: customer.id } },
            select: { date: true, qty: true },
        });
        return new Map(recent.map((invoice) => [
            invoice.id,
            rows.filter((row) => row.date >= invoice.periodStart && row.date <= invoice.periodEnd).reduce((sum, row) => sum + row.qty, 0),
        ]));
    }
};
PrismaSelfStore = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(forwardRef(() => WalletService))),
    __param(2, Inject(MAPS)),
    __param(3, Inject(STORAGE)),
    __metadata("design:paramtypes", [PrismaClient,
        WalletService, Object, Object])
], PrismaSelfStore);
export { PrismaSelfStore };
function snapOf(row) {
    return { id: row.id, date: iso(row.date), slot: slotOf(row.slot), qty: row.qty, status: row.status };
}
function invoicesOf(customer, missed) {
    return customer.invoices
        .filter((row) => row.kind === 'INVOICE' && (row.status === 'ISSUED' || row.status === 'PAID'))
        .slice(0, INVOICES)
        .map((row) => {
        const paid = customer.payments
            .filter((payment) => payment.invoiceId === row.id && payment.status === 'CONFIRMED')
            .reduce((sum, payment) => sum + payment.amount, 0);
        const closed = row.carriedAt !== null || row.status === 'PAID';
        return {
            id: row.id,
            number: row.number,
            periodStart: iso(row.periodStart),
            periodEnd: iso(row.periodEnd),
            total: row.total,
            remaining: closed ? 0 : Math.max(0, row.total - paid),
            delivered: row.lines.filter((line) => line.productId !== null).reduce((sum, line) => sum + line.qty, 0),
            missed: missed.get(row.id) ?? 0,
        };
    });
}
//# sourceMappingURL=self-service.store.js.map