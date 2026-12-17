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
import { formatPaisa } from '@zk/shared';
import { PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import { manifestPdf } from '../dispatch/manifest-pdf.js';
import { STORAGE } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { chargesByDelivery, previousWeek, settleWeek } from './bill.js';
import { reminderDayList } from './payments.js';
const TEMPLATE = 'weekly_invoice';
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function iso(value) {
    return value.toISOString().slice(0, 10);
}
function jsonNumber(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
let BillingService = class BillingService {
    prisma;
    storage;
    outbound;
    constructor(prisma, storage, outbound) {
        this.prisma = prisma;
        this.storage = storage;
        this.outbound = outbound;
    }
    async list() {
        const invoices = await this.prisma.invoice.findMany({
            include: {
                customer: true,
                lines: { include: { product: true } },
                payments: { select: { amount: true, status: true, method: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });
        const adjustments = await this.prisma.billingAdjustment.findMany({
            where: { invoiceId: null },
            include: { customer: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        const customers = await this.prisma.customer.findMany({
            select: { id: true, name: true, phone: true, billingMode: true },
            orderBy: { name: 'asc' },
            take: 200,
        });
        const statements = await this.prisma.walletStatement.findMany({
            include: { customer: true },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });
        const settings = await this.prisma.setting.findMany({
            where: { key: { in: ['billing.weekday', 'billing.hour', 'billing.reminderDays'] } },
        });
        const setting = (key) => settings.find((row) => row.key === key)?.value;
        return {
            invoices: invoices.map((invoice) => {
                const confirmed = invoice.payments.filter((payment) => payment.status === 'CONFIRMED');
                const delivered = new Map();
                for (const line of invoice.lines) {
                    if (!line.product || line.qty <= 0) {
                        continue;
                    }
                    delivered.set(line.product.unit, (delivered.get(line.product.unit) ?? 0) + line.qty);
                }
                return {
                    id: invoice.id,
                    customerId: invoice.customerId,
                    name: invoice.customer.name,
                    phone: invoice.customer.phone,
                    periodStart: iso(invoice.periodStart),
                    periodEnd: iso(invoice.periodEnd),
                    total: invoice.total,
                    status: invoice.status,
                    kind: invoice.kind,
                    carryForward: invoice.carryForward,
                    delivered: [...delivered.entries()].map(([unit, qty]) => ({ unit, qty })),
                    paid: confirmed.reduce((sum, payment) => sum + payment.amount, 0),
                    methods: [...new Set(confirmed.map((payment) => payment.method))],
                    pending: invoice.payments.some((payment) => payment.status === 'PENDING'),
                };
            }),
            adjustments: adjustments.map((row) => ({
                id: row.id,
                customerId: row.customerId,
                name: row.customer.name,
                type: row.type,
                amount: row.amount,
                reason: row.reason,
                approved: row.approved,
            })),
            customers,
            statements: statements.map((row) => ({
                id: row.id,
                customerId: row.customerId,
                name: row.customer.name,
                periodStart: iso(row.periodStart),
                periodEnd: iso(row.periodEnd),
                total: row.total,
            })),
            schedule: {
                weekday: jsonNumber(setting('billing.weekday'), 1),
                hour: jsonNumber(setting('billing.hour'), 6),
                reminderDays: reminderDayList(setting('billing.reminderDays')),
            },
        };
    }
    async setMode(customerId, mode) {
        try {
            const customer = await this.prisma.customer.update({ where: { id: customerId }, data: { billingMode: mode } });
            return { id: customer.id, billingMode: customer.billingMode };
        }
        catch {
            throw new NotFoundException('Customer not found');
        }
    }
    async run(billingDate, now = new Date()) {
        const period = previousWeek(billingDate);
        const start = asDate(period.start);
        const end = asDate(period.end);
        const customers = await this.prisma.customer.findMany({
            include: {
                subscriptions: { include: { product: true, deliveries: { where: { date: { gte: start, lte: end } } } } },
                invoices: true,
                payments: true,
                adjustments: { where: { approved: true, invoiceId: null } },
                walletStatements: { where: { periodStart: start, periodEnd: end }, select: { id: true } },
            },
        });
        let created = 0;
        let statements = 0;
        let duplicates = 0;
        let sent = 0;
        for (const customer of customers) {
            const result = await this.billOne(customer, period, now);
            if (result === 'duplicate') {
                duplicates += 1;
            }
            else if (result === 'statement') {
                statements += 1;
            }
            else if (result === 'created' || result === 'sent') {
                created += 1;
                if (result === 'sent') {
                    sent += 1;
                }
            }
        }
        return { period, created, statements, duplicates, sent };
    }
    async adjustment(input) {
        const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
        if (!customer) {
            throw new NotFoundException('Customer not found');
        }
        const row = await this.prisma.billingAdjustment.create({
            data: { customerId: input.customerId, type: input.type, amount: input.amount, reason: input.reason, approved: false },
        });
        return { id: row.id };
    }
    async approve(id) {
        const row = await this.prisma.billingAdjustment.findUnique({ where: { id } });
        if (!row) {
            throw new NotFoundException('Adjustment not found');
        }
        if (row.invoiceId) {
            throw new BadRequestException('That adjustment is already on an invoice');
        }
        await this.prisma.billingAdjustment.update({ where: { id }, data: { approved: true } });
        return { id };
    }
    async creditNote(input, now = new Date()) {
        const invoice = await this.prisma.invoice.findUnique({ where: { id: input.invoiceId } });
        if (!invoice || invoice.kind !== 'INVOICE' || invoice.status === 'VOID' || invoice.status === 'DRAFT') {
            throw new NotFoundException('Invoice not found');
        }
        if (input.amount > invoice.total) {
            throw new BadRequestException('A credit note cannot exceed the invoice');
        }
        const note = await this.prisma.invoice.create({
            data: {
                customerId: invoice.customerId,
                periodStart: invoice.periodStart,
                periodEnd: invoice.periodEnd,
                total: -input.amount,
                status: 'ISSUED',
                kind: 'CREDIT_NOTE',
                issuedAt: now,
                lines: {
                    create: { description: input.reason, qty: 1, unitPrice: -input.amount, amount: -input.amount },
                },
            },
        });
        return { id: note.id };
    }
    async pdf(id) {
        const invoice = await this.prisma.invoice.findUnique({
            where: { id },
            include: { customer: true, lines: true },
        });
        if (!invoice) {
            throw new NotFoundException('Invoice not found');
        }
        return manifestPdf(pdfLines(invoice.customer.name, iso(invoice.periodStart), iso(invoice.periodEnd), invoice.lines, invoice.total));
    }
    async billOne(customer, period, now) {
        const start = asDate(period.start);
        const end = asDate(period.end);
        const existing = customer.invoices.some((invoice) => invoice.kind === 'INVOICE' && iso(invoice.periodStart) === period.start && iso(invoice.periodEnd) === period.end);
        const stops = customer.subscriptions.flatMap((subscription) => subscription.deliveries.map((delivery) => ({
            id: delivery.id,
            date: iso(delivery.date),
            qty: delivery.qty,
            status: delivery.status,
            unitPrice: delivery.unitPrice ?? subscription.product.price,
            productId: subscription.product.id,
            productName: subscription.product.name,
            productUnit: subscription.product.unit,
        })));
        const ids = stops.map((stop) => stop.id);
        const entries = ids.length === 0 ? [] : await this.prisma.ledgerEntry.findMany({ where: { refType: 'Delivery', refId: { in: ids } } });
        const adjustments = customer.adjustments.map((row) => ({
            id: row.id,
            type: row.type === 'CREDIT' ? 'CREDIT' : 'DEBIT',
            amount: row.amount,
            reason: row.reason,
        }));
        const open = customer.invoices.filter((invoice) => invoice.carriedAt === null);
        const carryForward = balanceDue(open.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: false })), customer.payments);
        const outcome = settleWeek({
            mode: customer.billingMode,
            stops,
            charges: chargesByDelivery(entries.map((entry) => ({ refId: entry.refId, amount: entry.amount }))),
            adjustments,
            carryForward,
            alreadyIssued: existing,
            alreadyStated: customer.walletStatements.length > 0,
        });
        if (outcome.kind === 'SKIP') {
            return outcome.reason === 'duplicate' ? 'duplicate' : 'ignored';
        }
        if (outcome.kind === 'STATEMENT') {
            await this.prisma.walletStatement.create({
                data: {
                    customerId: customer.id,
                    periodStart: start,
                    periodEnd: end,
                    total: outcome.total,
                    lines: { create: outcome.lines.map((line) => ({ deliveryId: line.deliveryId, description: line.description, amount: line.amount })) },
                },
            });
            return 'statement';
        }
        const bill = outcome.bill;
        const invoice = await this.prisma.invoice.create({
            data: {
                customerId: customer.id,
                periodStart: start,
                periodEnd: end,
                total: bill.total,
                status: 'ISSUED',
                kind: 'INVOICE',
                carryForward: bill.carryForward,
                issuedAt: now,
                lines: {
                    create: bill.lines.map((line) => ({
                        productId: line.productId,
                        description: line.description,
                        qty: line.qty,
                        unitPrice: line.unitPrice,
                        amount: line.amount,
                    })),
                },
            },
        });
        if (open.length > 0) {
            await this.prisma.invoice.updateMany({
                where: { id: { in: open.map((row) => row.id) } },
                data: { carriedAt: now },
            });
        }
        const attached = bill.lines.map((line) => line.adjustmentId).filter((id) => id !== null);
        if (attached.length > 0) {
            await this.prisma.billingAdjustment.updateMany({
                where: { id: { in: attached } },
                data: { invoiceId: invoice.id },
            });
        }
        const bytes = manifestPdf(pdfLines(customer.name, period.start, period.end, bill.lines, bill.total));
        const stored = await this.storage.put({ key: `invoices/${invoice.id}.pdf`, body: bytes, contentType: 'application/pdf' });
        await this.prisma.invoice.update({ where: { id: invoice.id }, data: { storageKey: stored.key } });
        const template = await this.prisma.messageTemplate.findUnique({ where: { name_language: { name: TEMPLATE, language: 'EN' } } });
        if (!template?.approved) {
            return 'created';
        }
        try {
            await this.outbound.send({ kind: 'template', to: customer.phone, name: TEMPLATE, language: 'en', variables: [] }, now);
            return 'sent';
        }
        catch {
            return 'created';
        }
    }
};
BillingService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(STORAGE)),
    __param(2, Inject(WhatsAppOutbound)),
    __metadata("design:paramtypes", [PrismaClient, Object, WhatsAppOutbound])
], BillingService);
export { BillingService };
function pdfLines(name, start, end, lines, total) {
    return [
        `Invoice ${name}`,
        `${start} to ${end}`,
        ...lines.map((line) => `${line.description} x${line.qty} ${formatPaisa(line.amount)}`),
        `Total ${formatPaisa(total)}`,
    ];
}
