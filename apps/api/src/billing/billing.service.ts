import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { formatPaisa } from '@zk/shared';
import { PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import { manifestPdf } from '../dispatch/manifest-pdf.js';
import type { StorageProvider } from '../providers/types.js';
import { STORAGE } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { buildBill, previousWeek, type BillAdjustment, type BillDelivery } from './bill.js';

const TEMPLATE = 'weekly_invoice';

export type BillingRun = {
  period: { start: string; end: string };
  created: number;
  duplicates: number;
  sent: number;
};

export type InvoiceRow = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  periodStart: string;
  periodEnd: string;
  total: number;
  status: string;
  kind: string;
  carryForward: number;
};

export type AdjustmentRow = {
  id: string;
  customerId: string;
  name: string;
  type: string;
  amount: number;
  reason: string;
  approved: boolean;
};

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function iso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class BillingService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async list(): Promise<{ invoices: InvoiceRow[]; adjustments: AdjustmentRow[]; customers: { id: string; name: string }[] }> {
    const invoices = await this.prisma.invoice.findMany({
      include: { customer: true },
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
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return {
      invoices: invoices.map((invoice) => ({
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
      })),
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
    };
  }

  async run(billingDate: string, now = new Date()): Promise<BillingRun> {
    const period = previousWeek(billingDate);
    const start = asDate(period.start);
    const end = asDate(period.end);
    const customers = await this.prisma.customer.findMany({
      include: {
        subscriptions: { include: { product: true, deliveries: { where: { date: { gte: start, lte: end } } } } },
        invoices: true,
        payments: true,
        adjustments: { where: { approved: true, invoiceId: null } },
      },
    });
    let created = 0;
    let duplicates = 0;
    let sent = 0;
    for (const customer of customers) {
      const result = await this.billOne(customer, period, now);
      if (result === 'duplicate') {
        duplicates += 1;
      } else if (result === 'created' || result === 'sent') {
        created += 1;
        if (result === 'sent') {
          sent += 1;
        }
      }
    }
    return { period, created, duplicates, sent };
  }

  async adjustment(input: { customerId: string; type: 'CREDIT' | 'DEBIT'; amount: number; reason: string }): Promise<{ id: string }> {
    const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const row = await this.prisma.billingAdjustment.create({
      data: { customerId: input.customerId, type: input.type, amount: input.amount, reason: input.reason, approved: false },
    });
    return { id: row.id };
  }

  async approve(id: string): Promise<{ id: string }> {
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

  async creditNote(input: { invoiceId: string; amount: number; reason: string }, now = new Date()): Promise<{ id: string }> {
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

  async pdf(id: string): Promise<Uint8Array> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: { customer: true, lines: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return manifestPdf(pdfLines(invoice.customer.name, iso(invoice.periodStart), iso(invoice.periodEnd), invoice.lines, invoice.total));
  }

  private async billOne(
    customer: {
      id: string;
      name: string;
      phone: string;
      subscriptions: {
        product: { id: string; name: string; unit: string; price: number };
        deliveries: { date: Date; qty: number; status: string; unitPrice: number | null }[];
      }[];
      invoices: { id: string; status: string; total: number; kind: string; carriedAt: Date | null; periodStart: Date; periodEnd: Date }[];
      payments: { status: string; amount: number; invoiceId: string | null }[];
      adjustments: { id: string; type: string; amount: number; reason: string }[];
    },
    period: { start: string; end: string },
    now: Date,
  ): Promise<'ignored' | 'duplicate' | 'created' | 'sent'> {
    const start = asDate(period.start);
    const end = asDate(period.end);
    const existing = customer.invoices.some(
      (invoice) => invoice.kind === 'INVOICE' && iso(invoice.periodStart) === period.start && iso(invoice.periodEnd) === period.end,
    );
    const deliveries: BillDelivery[] = customer.subscriptions.flatMap((subscription) =>
      subscription.deliveries.map((delivery) => ({
        date: iso(delivery.date),
        qty: delivery.qty,
        status: delivery.status,
        unitPrice: delivery.unitPrice ?? subscription.product.price,
        productId: subscription.product.id,
        productName: subscription.product.name,
        productUnit: subscription.product.unit,
      })),
    );
    const adjustments: BillAdjustment[] = customer.adjustments.map((row) => ({
      id: row.id,
      type: row.type === 'CREDIT' ? 'CREDIT' : 'DEBIT',
      amount: row.amount,
      reason: row.reason,
    }));
    const open = customer.invoices.filter((invoice) => invoice.carriedAt === null);
    const carryForward = balanceDue(
      open.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: false })),
      customer.payments,
    );
    const bill = buildBill({ deliveries, adjustments, carryForward, alreadyIssued: existing });
    if (!bill) {
      return existing ? 'duplicate' : 'ignored';
    }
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
    const attached = bill.lines.map((line) => line.adjustmentId).filter((id): id is string => id !== null);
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
    } catch {
      return 'created';
    }
  }
}

function pdfLines(
  name: string,
  start: string,
  end: string,
  lines: readonly { description: string; qty: number; amount: number }[],
  total: number,
): string[] {
  return [
    `Invoice ${name}`,
    `${start} to ${end}`,
    ...lines.map((line) => `${line.description} x${line.qty} ${formatPaisa(line.amount)}`),
    `Total ${formatPaisa(total)}`,
  ];
}
