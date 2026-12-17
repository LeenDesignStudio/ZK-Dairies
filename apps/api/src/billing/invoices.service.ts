import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { businessDateIso, formatPaisa } from '@zk/shared';
import type { StorageProvider } from '../providers/types.js';
import { STORAGE } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { BillingService, documentNumber } from './billing.service.js';
import { invoiceState, matchesFilter, type InvoiceFacts, type InvoiceFilter, type InvoiceState } from './invoices.js';
import { daysAfter } from './payments.js';
import { PaymentsService } from './payments.service.js';

const PAGE = 25;

export type InvoiceRow = {
  id: string;
  number: number;
  kind: string;
  customerId: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  total: number;
  paid: number;
  carryForward: number;
  delivered: { unit: string; qty: number }[];
  methods: string[];
  state: InvoiceState;
  overdueDays: number;
};

const iso = (value: Date): string => value.toISOString().slice(0, 10);

const withMoney = {
  customer: { select: { name: true } },
  lines: { select: { qty: true, product: { select: { unit: true } } } },
  payments: { select: { amount: true, status: true, method: true } },
} satisfies Prisma.InvoiceInclude;

type Stored = Prisma.InvoiceGetPayload<{ include: typeof withMoney }>;

@Injectable()
export class InvoicesService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  /** The last billed week, and every invoice that still has money to collect. */
  async stats(now = new Date()) {
    const today = businessDateIso(now);
    const last = await this.prisma.invoice.findFirst({ where: { kind: 'INVOICE', status: { in: ['ISSUED', 'PAID'] } }, orderBy: { periodStart: 'desc' } });
    const [week, open] = await Promise.all([
      last
        ? this.prisma.invoice.findMany({
            where: { kind: 'INVOICE', status: { in: ['ISSUED', 'PAID'] }, periodStart: last.periodStart, periodEnd: last.periodEnd },
            include: withMoney,
          })
        : [],
      this.prisma.invoice.findMany({ where: { kind: 'INVOICE', status: 'ISSUED', carriedAt: null }, include: withMoney }),
    ]);
    const methods = new Map<string, number>();
    for (const payment of week.flatMap((row) => row.payments)) {
      if (payment.status === 'CONFIRMED') {
        methods.set(payment.method, (methods.get(payment.method) ?? 0) + payment.amount);
      }
    }
    return {
      period: last ? { start: iso(last.periodStart), end: iso(last.periodEnd) } : null,
      invoiced: week.reduce((sum, row) => sum + row.total, 0),
      invoices: week.length,
      collected: [...methods.values()].reduce((sum, value) => sum + value, 0),
      cash: methods.get('CASH') ?? 0,
      transfer: methods.get('BANK_TRANSFER') ?? 0,
      outstanding: open.reduce((sum, row) => sum + Math.max(0, row.total - paidOf(row)), 0),
      overdue: open.filter((row) => matchesFilter(facts(row), 'OVERDUE', today)).length,
    };
  }

  async page(input: { filter: InvoiceFilter; q?: string; week?: string; page: number }, now = new Date()) {
    const today = businessDateIso(now);
    const text = input.q?.trim() ?? '';
    const number = /^(?:INV|CN)?-?0*(\d{1,9})$/i.exec(text)?.[1];
    const rows = await this.prisma.invoice.findMany({
      where: {
        status: { in: ['ISSUED', 'PAID'] },
        ...(input.week ? { periodStart: new Date(`${input.week}T00:00:00.000Z`) } : {}),
        ...(text ? { OR: [{ customer: { name: { contains: text, mode: 'insensitive' } } }, ...(number ? [{ number: Number(number) }] : [])] } : {}),
      },
      include: withMoney,
      orderBy: { number: 'desc' },
    });
    const found = rows.filter((row) => matchesFilter(facts(row), input.filter, today));
    return { rows: found.slice((input.page - 1) * PAGE, input.page * PAGE).map((row) => toRow(row, today)), total: found.length, page: input.page, size: PAGE };
  }

  async detail(id: string, now = new Date()) {
    const today = businessDateIso(now);
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        lines: { include: { product: { select: { name: true, unit: true } } } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    const { customerId, periodStart, periodEnd } = invoice;
    const notes =
      invoice.kind === 'INVOICE'
        ? await this.prisma.invoice.findMany({ where: { customerId, periodStart, periodEnd, kind: 'CREDIT_NOTE', status: { not: 'VOID' } }, include: { lines: true }, orderBy: { number: 'asc' } })
        : [];
    const credited = notes.reduce((sum, note) => sum - note.total, 0);
    const paid = paidOf(invoice);
    return {
      id: invoice.id,
      number: invoice.number,
      kind: invoice.kind,
      customer: invoice.customer,
      periodStart: iso(periodStart),
      periodEnd: iso(periodEnd),
      issuedAt: invoice.issuedAt?.toISOString() ?? null,
      state: invoiceState(facts(invoice), today),
      lines: invoice.lines.map(lineOf).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9')),
      subtotal: invoice.total - invoice.carryForward,
      carryForward: invoice.carryForward,
      total: invoice.total,
      paid,
      left: Math.max(0, invoice.total - paid),
      creditLimit: invoice.kind === 'INVOICE' ? Math.max(0, invoice.total - credited) : 0,
      notes: notes.map((note) => ({ id: note.id, number: note.number, amount: -note.total, reason: note.lines[0]?.description ?? '', at: note.issuedAt?.toISOString() ?? null })),
      payments: invoice.payments.map((row) => ({ id: row.id, number: row.number, method: row.method, amount: row.amount, status: row.status, at: row.createdAt.toISOString() })),
    };
  }

  async send(id: string, now = new Date()): Promise<{ id: string; sent: true }> {
    const invoice = await this.prisma.invoice.findUnique({ where: { id }, include: { customer: true } });
    if (!invoice || invoice.status === 'DRAFT' || invoice.status === 'VOID') {
      throw new NotFoundException('Invoice not found');
    }
    const text = this.message(invoice.kind, invoice.number, invoice.total);
    const sent = (invoice.kind === 'INVOICE' && (await this.billing.send(invoice, invoice.customer, now))) || (await this.sendText(invoice.customer.phone, text, now));
    if (!sent) {
      throw new BadRequestException('WhatsApp did not take the message. The weekly_invoice template has to be approved, or the customer must have written in the last 24 hours.');
    }
    return { id, sent: true };
  }

  async creditNote(input: { invoiceId: string; amount: number; reason: string }, now = new Date()) {
    const note = await this.billing.creditNote(input, now);
    const invoice = await this.prisma.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { customer: true } });
    return { ...note, told: await this.sendText(invoice.customer.phone, this.message('CREDIT_NOTE', note.number, note.total), now) };
  }

  async proofs() {
    const rows = await this.prisma.payment.findMany({
      where: { status: 'PENDING' },
      include: { customer: { select: { name: true } }, invoice: { select: { number: true } } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id,
      number: row.number,
      customerId: row.customerId,
      name: row.customer.name,
      invoice: row.invoice?.number ?? null,
      invoiceId: row.invoiceId,
      amount: row.amount,
      method: row.method,
      reference: row.reference ?? '',
      proof: row.proofFileId !== null,
      at: row.createdAt.toISOString(),
    }));
  }

  async proofUrl(id: string): Promise<{ url: string }> {
    const payment = await this.prisma.payment.findUnique({ where: { id }, select: { proofFileId: true } });
    if (!payment?.proofFileId) {
      throw new NotFoundException('There is no slip for this payment');
    }
    return { url: await this.storage.signedUrl(payment.proofFileId) };
  }

  approve(id: string): Promise<{ id: string; status: 'CONFIRMED'; balance: number }> {
    return this.payments.approve(id);
  }

  reject(id: string, reason: string): Promise<{ id: string; status: 'REJECTED'; told: boolean }> {
    return this.payments.reject(id, reason);
  }

  /** Customers for the payment and credit note forms, with what each still owes. */
  async payers(q: string, id?: string) {
    const digits = q.replace(/\D/g, '').replace(/^0/, '');
    const customers = await this.prisma.customer.findMany({
      where: id ? { id } : {},
      select: { id: true, name: true, phone: true, billingMode: true },
      orderBy: { name: 'asc' },
    });
    const text = q.trim().toLowerCase();
    // Phones are sealed in the database, so the match happens here.
    const found = id ? customers : customers.filter((row) => row.name.toLowerCase().includes(text) || (digits.length >= 3 && row.phone.includes(digits))).slice(0, 20);
    const open = await this.prisma.invoice.findMany({
      where: { customerId: { in: found.map((row) => row.id) }, kind: 'INVOICE', status: 'ISSUED', carriedAt: null },
      include: { payments: { select: { amount: true, status: true, method: true } } },
      orderBy: { periodStart: 'asc' },
    });
    return found.map((row) => ({
      ...row,
      invoices: open
        .filter((invoice) => invoice.customerId === row.id)
        .map((invoice) => ({ id: invoice.id, number: invoice.number, left: invoice.total - paidOf(invoice) }))
        .filter((invoice) => invoice.left > 0),
    }));
  }

  private message(kind: string, number: number, total: number): string {
    const label = documentNumber(kind, number);
    return kind === 'CREDIT_NOTE'
      ? `Credit note ${label}: ${formatPaisa(Math.abs(total))} has been taken off your bill.`
      : `Invoice ${label}: ${formatPaisa(total)}.`;
  }

  private async sendText(phone: string, body: string, now: Date): Promise<boolean> {
    try {
      await this.outbound.send({ kind: 'text', to: phone, body }, now);
      return true;
    } catch {
      return false;
    }
  }
}

function paidOf(row: { payments: readonly { amount: number; status: string }[] }): number {
  return row.payments.filter((payment) => payment.status === 'CONFIRMED').reduce((sum, payment) => sum + payment.amount, 0);
}

function facts(row: {
  kind: string;
  status: string;
  total: number;
  carriedAt: Date | null;
  issuedAt: Date | null;
  payments: readonly { amount: number; status: string }[];
}): InvoiceFacts {
  return {
    kind: row.kind,
    total: row.total,
    paid: row.status === 'PAID' ? row.total : paidOf(row),
    pending: row.payments.some((payment) => payment.status === 'PENDING'),
    carried: row.carriedAt !== null,
    issuedOn: row.issuedAt ? businessDateIso(row.issuedAt) : null,
  };
}

function toRow(row: Stored, today: string): InvoiceRow {
  const delivered = new Map<string, number>();
  for (const line of row.lines) {
    if (line.product && line.qty > 0) {
      delivered.set(line.product.unit, (delivered.get(line.product.unit) ?? 0) + line.qty);
    }
  }
  return {
    id: row.id,
    number: row.number,
    kind: row.kind,
    customerId: row.customerId,
    name: row.customer.name,
    periodStart: iso(row.periodStart),
    periodEnd: iso(row.periodEnd),
    total: row.total,
    paid: paidOf(row),
    carryForward: row.carryForward,
    delivered: [...delivered.entries()].map(([unit, qty]) => ({ unit, qty })),
    methods: [...new Set(row.payments.filter((payment) => payment.status === 'CONFIRMED').map((payment) => payment.method))],
    state: invoiceState(facts(row), today),
    overdueDays: row.issuedAt ? Math.max(0, daysAfter(businessDateIso(row.issuedAt), today)) : 0,
  };
}

/** Delivery lines are stored as "2026-12-07 Full cream milk 1L". The day gets its own column on screen. */
function lineOf(line: { id: string; description: string; qty: number; unitPrice: number; amount: number; product: { name: string; unit: string } | null }) {
  const match = /^(\d{4}-\d{2}-\d{2}) (.+)$/.exec(line.description);
  return { id: line.id, date: match?.[1] ?? null, item: match?.[2] ?? line.description, qty: line.qty, unitPrice: line.unitPrice, amount: line.amount };
}
