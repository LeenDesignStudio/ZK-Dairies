import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { Prisma, PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import type { StorageProvider } from '../providers/types.js';
import { STORAGE } from '../providers/tokens.js';
import { NotifyService } from '../notify/notify.service.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { allocate, allocationTargets, dueReminderOffsets, reminderDayList, statementDue, weekStart } from './payments.js';

const REMINDER = 'payment_reminder';
const STATEMENT = 'weekly_statement';
const PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export type RecordPayment = {
  customerId: string;
  method: 'CASH' | 'BANK_TRANSFER' | 'OTHER';
  amount: number;
  riderId?: string;
  date?: string;
  reference?: string;
  proofBase64?: string;
  contentType?: string;
  invoiceId?: string;
};

export type MoneySummary = {
  payments: {
    id: string;
    name: string;
    method: string;
    amount: number;
    status: string;
    rider: string;
    reference: string;
    at: string;
    proof: boolean;
    invoiceId: string | null;
  }[];
  collections: { id: string; rider: string; date: string; amount: number }[];
  riders: { id: string; name: string }[];
};

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function iso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
    @Optional() @Inject(NotifyService) private readonly notify?: NotifyService,
  ) {}

  async summary(): Promise<MoneySummary> {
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

  async record(input: RecordPayment): Promise<{ ids: string[]; balance: number }> {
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
      let collectionId: string | null = null;
      if (input.method === 'CASH' && input.riderId && input.date) {
        const collection = await tx.cashCollection.upsert({
          where: { date_riderId: { date: asDate(input.date), riderId: input.riderId } },
          create: { riderId: input.riderId, date: asDate(input.date), amount: input.amount },
          update: { amount: { increment: input.amount } },
        });
        collectionId = collection.id;
      }
      const created: string[] = [];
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
    if (this.notify) {
      try {
        await this.notify.sendEvent({ customerId: customer.id, event: 'PAYMENT' });
      } catch (error) {
        console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
    return { ids, balance: await this.balanceOf(customer.id) };
  }

  async remind(today: string): Promise<{ reminders: number; statements: number }> {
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
      const balance = balanceDue(
        customer.invoices.map((invoice) => ({
          id: invoice.id,
          status: invoice.status,
          total: invoice.total,
          carried: invoice.carriedAt !== null,
        })),
        customer.payments,
      );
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
          if (await this.sendTemplate(customer.phone, REMINDER)) {
            await this.prisma.paymentReminder.create({ data: { invoiceId: invoice.id, dayOffset: offset } });
            reminders += 1;
          }
        }
      }
      const sent = customer.statements.some((statement) => iso(statement.weekStart) === week);
      if (statementDue(weekday, today, balance, sent) && (await this.sendTemplate(customer.phone, STATEMENT))) {
        await this.prisma.statementSend.create({ data: { customerId: customer.id, weekStart: asDate(week) } });
        statements += 1;
      }
    }
    return { reminders, statements };
  }

  private async balanceOf(customerId: string): Promise<number> {
    const invoices = await this.prisma.invoice.findMany({ where: { customerId } });
    const payments = await this.prisma.payment.findMany({ where: { customerId } });
    return balanceDue(
      invoices.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: invoice.carriedAt !== null })),
      payments,
    );
  }

  private async proofKey(input: RecordPayment): Promise<string | null> {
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

  private async attachProof(tx: Prisma.TransactionClient, customerId: string, key: string): Promise<void> {
    const existing = await tx.conversation.findFirst({ where: { customerId }, orderBy: { createdAt: 'desc' } });
    const conversation = existing ?? (await tx.conversation.create({ data: { customerId } }));
    await tx.message.create({
      data: { conversationId: conversation.id, direction: 'OUTBOUND', body: 'Payment proof', status: 'SENT', mediaKey: key },
    });
  }

  private async sendTemplate(phone: string, name: string): Promise<boolean> {
    const template = await this.prisma.messageTemplate.findUnique({ where: { name_language: { name, language: 'EN' } } });
    if (!template?.approved) {
      return false;
    }
    try {
      await this.outbound.send({ kind: 'template', to: phone, name, language: 'en', variables: [] });
      return true;
    } catch {
      return false;
    }
  }

  private async numberSetting(key: string, fallback: number): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return typeof row?.value === 'number' ? row.value : fallback;
  }
}
