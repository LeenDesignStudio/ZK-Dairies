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
import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { t } from '@zk/i18n';
import { businessDateIso, formatPaisa } from '@zk/shared';
import { PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import { STORAGE } from '../providers/tokens.js';
import { WhatsAppUpdates } from '../whatsapp/updates.service.js';
import { NotifyService } from '../notify/notify.service.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { allocate, allocationTargets, dueReminderOffsets, reminderDayList, statementDue, weekStart } from './payments.js';
const REMINDER = 'payment_reminder';
const STATEMENT = 'weekly_statement';
const PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function iso(value) {
    return value.toISOString().slice(0, 10);
}
let PaymentsService = class PaymentsService {
    prisma;
    storage;
    outbound;
    notify;
    updates;
    constructor(prisma, storage, outbound, notify, updates) {
        this.prisma = prisma;
        this.storage = storage;
        this.outbound = outbound;
        this.notify = notify;
        this.updates = updates;
    }
    async summary() {
        const [payments, collections, riders] = await Promise.all([
            this.prisma.payment.findMany({
                include: { customer: true, cashCollection: { include: { rider: true } } },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
            this.prisma.cashCollection.findMany({ include: { rider: true }, orderBy: { date: 'desc' }, take: 50 }),
            this.prisma.rider.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        return {
            payments: payments.map((payment) => ({
                id: payment.id,
                name: payment.customer.name,
                method: payment.method,
                amount: payment.amount,
                status: payment.status,
                rider: payment.cashCollection?.rider.name ?? '',
                reference: payment.reference ?? '',
                at: payment.createdAt.toISOString(),
                proof: payment.proofFileId !== null,
                invoiceId: payment.invoiceId,
            })),
            collections: collections.map((collection) => ({
                id: collection.id,
                rider: collection.rider.name,
                date: iso(collection.date),
                amount: collection.amount,
            })),
            riders,
        };
    }
    async record(input) {
        if (input.method === 'CASH' && (!input.riderId || !input.date)) {
            throw new BadRequestException('Cash needs a rider and a date');
        }
        const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
        if (!customer) {
            throw new NotFoundException('Customer not found');
        }
        if (input.method === 'CASH' && input.riderId) {
            const rider = await this.prisma.rider.findUnique({ where: { id: input.riderId } });
            if (!rider) {
                throw new NotFoundException('Rider not found');
            }
        }
        const proofKey = await this.proofKey(input);
        const uploaded = Boolean(input.proofBase64);
        const open = await this.prisma.invoice.findMany({
            where: { customerId: customer.id, carriedAt: null, kind: 'INVOICE', status: { in: ['ISSUED', 'PAID'] } },
            orderBy: [{ periodStart: 'asc' }, { createdAt: 'asc' }],
        });
        const paid = await this.prisma.payment.findMany({
            where: { invoiceId: { in: open.map((invoice) => invoice.id) }, status: 'CONFIRMED' },
        });
        const remaining = open.map((invoice) => ({
            id: invoice.id,
            remaining: invoice.total - paid.filter((payment) => payment.invoiceId === invoice.id).reduce((sum, payment) => sum + payment.amount, 0),
        }));
        const targets = allocationTargets(remaining, input.invoiceId);
        if (!targets) {
            throw new BadRequestException('invoiceId: unknown');
        }
        const allocation = allocate(input.amount, targets);
        const slices = [
            ...allocation.slices,
            ...(allocation.unallocated > 0 ? [{ invoiceId: null, amount: allocation.unallocated }] : []),
        ];
        const ids = await this.prisma.$transaction(async (tx) => {
            let collectionId = null;
            if (input.method === 'CASH' && input.riderId && input.date) {
                const collection = await tx.cashCollection.upsert({
                    where: { date_riderId: { date: asDate(input.date), riderId: input.riderId } },
                    create: { riderId: input.riderId, date: asDate(input.date), amount: input.amount },
                    update: { amount: { increment: input.amount } },
                });
                collectionId = collection.id;
            }
            const created = [];
            for (const slice of slices) {
                const payment = await tx.payment.create({
                    data: {
                        customerId: customer.id,
                        invoiceId: slice.invoiceId,
                        cashCollectionId: collectionId,
                        method: input.method,
                        amount: slice.amount,
                        reference: input.reference ?? null,
                        status: 'CONFIRMED',
                        proofFileId: proofKey,
                    },
                });
                created.push(payment.id);
                if (slice.invoiceId) {
                    const invoice = remaining.find((row) => row.id === slice.invoiceId);
                    if (invoice && invoice.remaining === slice.amount) {
                        await tx.invoice.update({ where: { id: slice.invoiceId }, data: { status: 'PAID' } });
                    }
                }
            }
            if (uploaded && proofKey) {
                await this.attachProof(tx, customer.id, proofKey);
            }
            return created;
        });
        // A rider's receipt goes out from the rider app, so the fuller message is for payments staff record.
        await this.tellPaid(customer.id, input.riderId ? null : (ids[0] ?? null));
        return { ids, balance: await this.balanceOf(customer.id) };
    }
    /** Accept a slip for the amount it claims. Money beyond its invoice goes to the next oldest, then stays as credit. */
    async approve(id) {
        const payment = await this.pending(id);
        await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.payment.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CONFIRMED' } });
            if (claimed.count !== 1) {
                throw new BadRequestException('That payment was already checked');
            }
            const open = await tx.invoice.findMany({
                where: { customerId: payment.customerId, carriedAt: null, kind: 'INVOICE', status: 'ISSUED' },
                include: { payments: { where: { status: 'CONFIRMED', NOT: { id } }, select: { amount: true } } },
                orderBy: [{ periodStart: 'asc' }, { createdAt: 'asc' }],
            });
            const remaining = open
                .map((invoice) => ({ id: invoice.id, remaining: invoice.total - invoice.payments.reduce((sum, row) => sum + row.amount, 0) }))
                .sort((a, b) => Number(b.id === payment.invoiceId) - Number(a.id === payment.invoiceId));
            const { slices, unallocated } = allocate(payment.amount, remaining);
            const parts = [...slices, ...(unallocated > 0 ? [{ invoiceId: null, amount: unallocated }] : [])];
            for (const [index, part] of parts.entries()) {
                if (index === 0) {
                    await tx.payment.update({ where: { id }, data: part });
                }
                else {
                    await tx.payment.create({
                        data: {
                            ...part,
                            customerId: payment.customerId,
                            method: payment.method,
                            reference: payment.reference,
                            status: 'CONFIRMED',
                            proofFileId: payment.proofFileId,
                        },
                    });
                }
                if (part.invoiceId && remaining.find((row) => row.id === part.invoiceId)?.remaining === part.amount) {
                    await tx.invoice.update({ where: { id: part.invoiceId }, data: { status: 'PAID' } });
                }
            }
        });
        await this.tellPaid(payment.customerId, id);
        return { id, status: 'CONFIRMED', balance: await this.balanceOf(payment.customerId) };
    }
    async reject(id, reason) {
        const payment = await this.pending(id);
        const claimed = await this.prisma.payment.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'REJECTED' } });
        if (claimed.count !== 1) {
            throw new BadRequestException('That payment was already checked');
        }
        const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: payment.customerId } });
        const body = t(customer.language === 'UR' ? 'ur' : 'en', 'desk.billing.slipRejected').replaceAll('{reason}', reason);
        try {
            await this.outbound.send({ kind: 'text', to: customer.phone, body });
            return { id, status: 'REJECTED', told: true };
        }
        catch {
            return { id, status: 'REJECTED', told: false };
        }
    }
    async pending(id) {
        const payment = await this.prisma.payment.findUnique({ where: { id } });
        if (!payment) {
            throw new NotFoundException('Payment not found');
        }
        if (payment.status !== 'PENDING') {
            throw new BadRequestException('That payment was already checked');
        }
        return payment;
    }
    async tellPaid(customerId, paymentId) {
        const updates = this.updates;
        const chat = updates && paymentId ? () => updates.paymentConfirmed(paymentId) : undefined;
        try {
            await this.notify?.sendEvent({ customerId, event: 'PAYMENT', chat });
        }
        catch (error) {
            console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async remind(today) {
        const offsets = reminderDayList((await this.prisma.setting.findUnique({ where: { key: 'billing.reminderDays' } }))?.value);
        const weekday = await this.numberSetting('billing.statementWeekday', 1);
        const customers = await this.prisma.customer.findMany({
            include: {
                invoices: { include: { payments: true, reminders: true } },
                payments: true,
                statements: true,
            },
        });
        let reminders = 0;
        let statements = 0;
        const week = weekStart(today);
        for (const customer of customers) {
            const balance = balanceDue(customer.invoices.map((invoice) => ({
                id: invoice.id,
                status: invoice.status,
                total: invoice.total,
                carried: invoice.carriedAt !== null,
            })), customer.payments);
            if (balance <= 0 || !customer.whatsappOptIn) {
                continue;
            }
            for (const invoice of customer.invoices) {
                if (invoice.kind !== 'INVOICE' || invoice.carriedAt || !invoice.issuedAt) {
                    continue;
                }
                const paid = invoice.payments.filter((payment) => payment.status === 'CONFIRMED').reduce((sum, payment) => sum + payment.amount, 0);
                if (invoice.total - paid <= 0) {
                    continue;
                }
                const due = dueReminderOffsets({
                    issuedOn: businessDateIso(invoice.issuedAt),
                    today,
                    offsets,
                    sent: invoice.reminders.map((reminder) => reminder.dayOffset),
                    balance,
                });
                for (const offset of due) {
                    const facts = { name: customer.name.split(' ')[0] ?? customer.name, invoice: `INV-${String(invoice.number).padStart(4, '0')}`, amount: formatPaisa(invoice.total - paid) };
                    if (await this.sendTemplate(customer.phone, REMINDER, facts)) {
                        await this.prisma.paymentReminder.create({ data: { invoiceId: invoice.id, dayOffset: offset } });
                        reminders += 1;
                    }
                }
            }
            const sent = customer.statements.some((statement) => iso(statement.weekStart) === week);
            if (statementDue(weekday, today, balance, sent) && (await this.sendTemplate(customer.phone, STATEMENT, { name: customer.name.split(' ')[0] ?? customer.name, amount: formatPaisa(balance) }))) {
                await this.prisma.statementSend.create({ data: { customerId: customer.id, weekStart: asDate(week) } });
                statements += 1;
            }
        }
        return { reminders, statements };
    }
    async balanceOf(customerId) {
        const invoices = await this.prisma.invoice.findMany({ where: { customerId } });
        const payments = await this.prisma.payment.findMany({ where: { customerId } });
        return balanceDue(invoices.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: invoice.carriedAt !== null })), payments);
    }
    async proofKey(input) {
        if (input.proofBase64) {
            if (!input.contentType || !PROOF_TYPES.has(input.contentType)) {
                throw new BadRequestException('Proof must be a JPEG, PNG, WebP, or PDF');
            }
            const bytes = Buffer.from(input.proofBase64, 'base64');
            if (bytes.length === 0 || bytes.length > 2_000_000) {
                throw new BadRequestException('Proof image is empty or too large');
            }
            const key = `payments/${input.customerId}-${Date.now()}`;
            await this.storage.put({ key, body: new Uint8Array(bytes), contentType: input.contentType });
            return key;
        }
        if (input.method !== 'BANK_TRANSFER') {
            return null;
        }
        const message = await this.prisma.message.findFirst({
            where: { mediaKey: { not: null }, direction: 'INBOUND', conversation: { customerId: input.customerId } },
            orderBy: { createdAt: 'desc' },
        });
        return message?.mediaKey ?? null;
    }
    async attachProof(tx, customerId, key) {
        const existing = await tx.conversation.findFirst({ where: { customerId }, orderBy: { createdAt: 'desc' } });
        const conversation = existing ?? (await tx.conversation.create({ data: { customerId } }));
        await tx.message.create({
            data: { conversationId: conversation.id, direction: 'OUTBOUND', body: 'Payment proof', status: 'SENT', mediaKey: key },
        });
    }
    /** Fills the variables the stored template names. One without variables is sent as it is. */
    async sendTemplate(phone, name, facts) {
        const template = await this.prisma.messageTemplate.findUnique({ where: { name_language: { name, language: 'EN' } } });
        if (!template?.approved) {
            return false;
        }
        const wanted = Array.isArray(template.variables) ? template.variables.filter((item) => typeof item === 'string') : [];
        const variables = wanted.map((item) => facts[item] ?? '-');
        try {
            await this.outbound.send({ kind: 'template', to: phone, name, language: 'en', variables });
            return true;
        }
        catch {
            return false;
        }
    }
    async numberSetting(key, fallback) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        return typeof row?.value === 'number' ? row.value : fallback;
    }
};
PaymentsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(STORAGE)),
    __param(2, Inject(WhatsAppOutbound)),
    __param(3, Optional()),
    __param(3, Inject(NotifyService)),
    __param(4, Optional()),
    __param(4, Inject(WhatsAppUpdates)),
    __metadata("design:paramtypes", [PrismaClient, Object, WhatsAppOutbound,
        NotifyService,
        WhatsAppUpdates])
], PaymentsService);
export { PaymentsService };
//# sourceMappingURL=payments.service.js.map