import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { formatPaisa } from '@zk/shared';
import { PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import { manifestPdf } from '../dispatch/manifest-pdf.js';
import type { StorageProvider } from '../providers/types.js';
import { STORAGE } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { chargesByDelivery, previousWeek, settleWeek, type BillAdjustment, type BillingMode, type WeekStop } from './bill.js';
import { reminderDayList } from './payments.js';

const TEMPLATE = 'weekly_invoice';

export type BillingRun = {
  period: { start: string; end: string };
  created: number;
  statements: number;
  duplicates: number;
  sent: number;
};

export type BillingPreview = {
  period: { start: string; end: string };
  invoices: { customerId: string; name: string; lines: number; total: number; carryForward: number }[];
  total: number;
  statements: number;
  duplicates: number;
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

type BilledCustomer = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  billingMode: BillingMode;
  walletStatements: { id: string }[];
  subscriptions: {
    product: { id: string; name: string; unit: string; price: number };
    deliveries: { id: string; date: Date; qty: number; status: string; unitPrice: number | null }[];
  }[];
  invoices: { id: string; status: string; total: number; kind: string; carriedAt: Date | null; periodStart: Date; periodEnd: Date }[];
  payments: { status: string; amount: number; invoiceId: string | null }[];
  adjustments: { id: string; type: string; amount: number; reason: string }[];
};

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function iso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function jsonNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

@Injectable()
export class BillingService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async list(): Promise<{
    customers: { id: string; name: string; billingMode: BillingMode }[];
    adjustments: AdjustmentRow[];
    statements: { id: string; customerId: string; name: string; periodStart: string; periodEnd: string; total: number }[];
    schedule: { weekday: number; hour: number; reminderDays: number[] };
  }> {
    const [customers, adjustments, statements, settings] = await Promise.all([
      this.prisma.customer.findMany({
        select: { id: true, name: true, billingMode: true },
        orderBy: { name: 'asc' },
        take: 200,
      }),
      this.prisma.billingAdjustment.findMany({
        where: { invoiceId: null },
        include: { customer: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.walletStatement.findMany({ include: { customer: true }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.setting.findMany({ where: { key: { in: ['billing.weekday', 'billing.hour', 'billing.reminderDays'] } } }),
    ]);
    const setting = (key: string) => settings.find((row) => row.key === key)?.value;
    return {
      customers,
      adjustments: adjustments.map((row) => ({
        id: row.id,
        customerId: row.customerId,
        name: row.customer.name,
        type: row.type,
        amount: row.amount,
        reason: row.reason,
        approved: row.approved,
      })),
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

  async setMode(customerId: string, mode: BillingMode): Promise<{ id: string; billingMode: BillingMode }> {
    try {
      const customer = await this.prisma.customer.update({ where: { id: customerId }, data: { billingMode: mode } });
      return { id: customer.id, billingMode: customer.billingMode };
    } catch {
      throw new NotFoundException('Customer not found');
    }
  }

  private week(start: Date, end: Date) {
    return this.prisma.customer.findMany({
      include: {
        subscriptions: { include: { product: true, deliveries: { where: { date: { gte: start, lte: end } } } } },
        invoices: true,
        payments: true,
        adjustments: { where: { approved: true, invoiceId: null } },
        walletStatements: { where: { periodStart: start, periodEnd: end }, select: { id: true } },
      },
    });
  }

  /** What a run on this date would write. Nothing is saved or sent. */
  async preview(billingDate: string): Promise<BillingPreview> {
    const period = previousWeek(billingDate);
    const result: BillingPreview = { period, invoices: [], total: 0, statements: 0, duplicates: 0 };
    for (const customer of await this.week(asDate(period.start), asDate(period.end))) {
      const { outcome } = await this.settle(customer, period);
      if (outcome.kind === 'INVOICE') {
        const { bill } = outcome;
        result.invoices.push({ customerId: customer.id, name: customer.name, lines: bill.lines.length, total: bill.total, carryForward: bill.carryForward });
        result.total += bill.total;
      } else if (outcome.kind === 'STATEMENT') {
        result.statements += 1;
      } else if (outcome.reason === 'duplicate') {
        result.duplicates += 1;
      }
    }
    result.invoices.sort((a, b) => b.total - a.total);
    return result;
  }

  async run(billingDate: string, now = new Date()): Promise<BillingRun> {
    const period = previousWeek(billingDate);
    const customers = await this.week(asDate(period.start), asDate(period.end));
    let created = 0;
    let statements = 0;
    let duplicates = 0;
    let sent = 0;
    for (const customer of customers) {
      const result = await this.billOne(customer, period, now);
      if (result === 'duplicate') {
        duplicates += 1;
      } else if (result === 'statement') {
        statements += 1;
      } else if (result === 'created' || result === 'sent') {
        created += 1;
        if (result === 'sent') {
          sent += 1;
        }
      }
    }
    return { period, created, statements, duplicates, sent };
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

  async creditNote(input: { invoiceId: string; amount: number; reason: string }, now = new Date()): Promise<{ id: string; number: number; total: number }> {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: input.invoiceId } });
    if (!invoice || invoice.kind !== 'INVOICE' || invoice.status === 'VOID' || invoice.status === 'DRAFT') {
      throw new NotFoundException('Invoice not found');
    }
    if (input.amount > invoice.total - (await this.credited(invoice))) {
      throw new BadRequestException('Credit notes cannot add up to more than the invoice');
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
    return { id: note.id, number: note.number, total: note.total };
  }

  /** Credit notes share the customer and week of the invoice they correct. */
  async credited(invoice: { customerId: string; periodStart: Date; periodEnd: Date }): Promise<number> {
    const { customerId, periodStart, periodEnd } = invoice;
    const sum = await this.prisma.invoice.aggregate({
      where: { customerId, periodStart, periodEnd, kind: 'CREDIT_NOTE', status: { not: 'VOID' } },
      _sum: { total: true },
    });
    return -(sum._sum.total ?? 0);
  }

  async pdf(id: string): Promise<Uint8Array> {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: { customer: true, lines: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    return this.document(invoice, invoice.customer.name, invoice.lines);
  }

  private async settle(customer: BilledCustomer, period: { start: string; end: string }) {
    const existing = customer.invoices.some(
      (invoice) => invoice.kind === 'INVOICE' && iso(invoice.periodStart) === period.start && iso(invoice.periodEnd) === period.end,
    );
    const stops: WeekStop[] = customer.subscriptions.flatMap((subscription) =>
      subscription.deliveries.map((delivery) => ({
        id: delivery.id,
        date: iso(delivery.date),
        qty: delivery.qty,
        status: delivery.status,
        unitPrice: delivery.unitPrice ?? subscription.product.price,
        productId: subscription.product.id,
        productName: subscription.product.name,
        productUnit: subscription.product.unit,
      })),
    );
    const ids = stops.map((stop) => stop.id);
    const entries = ids.length === 0 ? [] : await this.prisma.ledgerEntry.findMany({ where: { refType: 'Delivery', refId: { in: ids } } });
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
    const outcome = settleWeek({
      mode: customer.billingMode,
      stops,
      charges: chargesByDelivery(entries.map((entry) => ({ refId: entry.refId, amount: entry.amount }))),
      adjustments,
      carryForward,
      alreadyIssued: existing,
      alreadyStated: customer.walletStatements.length > 0,
    });
    return { outcome, open };
  }

  private async billOne(
    customer: BilledCustomer,
    period: { start: string; end: string },
    now: Date,
  ): Promise<'ignored' | 'duplicate' | 'statement' | 'created' | 'sent'> {
    const start = asDate(period.start);
    const end = asDate(period.end);
    const { outcome, open } = await this.settle(customer, period);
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
    const attached = bill.lines.map((line) => line.adjustmentId).filter((id): id is string => id !== null);
    if (attached.length > 0) {
      await this.prisma.billingAdjustment.updateMany({
        where: { id: { in: attached } },
        data: { invoiceId: invoice.id },
      });
    }
    const bytes = await this.document(invoice, customer.name, bill.lines);
    const stored = await this.storage.put({ key: `invoices/${invoice.id}.pdf`, body: bytes, contentType: 'application/pdf' });
    await this.prisma.invoice.update({ where: { id: invoice.id }, data: { storageKey: stored.key } });
    return (await this.send(invoice, customer, now)) ? 'sent' : 'created';
  }

  /** The weekly_invoice template, in the customer's language when that one is approved. */
  async send(
    invoice: { number: number; total: number },
    customer: { name: string; phone: string; language: 'EN' | 'UR' },
    now = new Date(),
  ): Promise<boolean> {
    const templates = await this.prisma.messageTemplate.findMany({ where: { name: TEMPLATE, approved: true } });
    const template = templates.find((row) => row.language === customer.language) ?? templates[0];
    if (!template) {
      return false;
    }
    const values = [customer.name.split(' ')[0] ?? customer.name, documentNumber('INVOICE', invoice.number), formatPaisa(invoice.total)];
    const count = Array.isArray(template.variables) ? template.variables.length : 0;
    try {
      await this.outbound.send(
        { kind: 'template', to: customer.phone, name: TEMPLATE, language: template.language === 'UR' ? 'ur' : 'en', variables: values.slice(0, count) },
        now,
      );
      return true;
    } catch (error) {
      console.error(`Invoice message: ${error instanceof Error ? error.message : 'failed'}`);
      return false;
    }
  }

  private async document(
    invoice: { number: number; kind: 'INVOICE' | 'CREDIT_NOTE'; periodStart: Date; periodEnd: Date; total: number },
    name: string,
    lines: readonly { description: string; qty: number; amount: number }[],
  ): Promise<Uint8Array> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: ['bank.name', 'bank.title', 'bank.iban', 'billing.invoiceFooter'] } } });
    const text = (key: string): string => {
      const value = rows.find((row) => row.key === key)?.value;
      return typeof value === 'string' ? value : '';
    };
    const bank = [text('bank.name'), text('bank.title'), text('bank.iban')].filter((part) => part.length > 0);
    return manifestPdf([
      'ZK Premier Dairies',
      `${invoice.kind === 'CREDIT_NOTE' ? 'Credit note' : 'Invoice'} ${documentNumber(invoice.kind, invoice.number)}`,
      name,
      `${iso(invoice.periodStart)} to ${iso(invoice.periodEnd)}`,
      '',
      ...lines.map((line) => `${line.description} x${line.qty} ${formatPaisa(line.amount)}`),
      '',
      `Total ${formatPaisa(invoice.total)}`,
      ...(invoice.kind === 'INVOICE' && bank.length > 0 ? ['', 'Pay by bank transfer to', ...bank] : []),
      ...(text('billing.invoiceFooter') ? ['', text('billing.invoiceFooter')] : []),
    ]);
  }
}

export function documentNumber(kind: string, number: number): string {
  return `${kind === 'CREDIT_NOTE' ? 'CN' : 'INV'}-${String(number).padStart(4, '0')}`;
}
