import { Body, Controller, Get, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { slaOverdue } from '../support/handoff.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { balanceDue } from './balance.js';
import { ImportService, type ImportReport } from './import.service.js';

type SubscriptionRow = {
  id: string;
  name: string;
  phone: string;
  zone: string;
  product: string;
  qtyPerDay: number;
  slot: string;
  startDate: string;
  status: 'ACTIVE' | 'PAUSED';
  nextDate: string | null;
  nextStatus: string | null;
  balancePaisa: number;
};

type ChangeRow = {
  id: string;
  name: string;
  phone: string;
  qtyPerDay: number;
  slot: string;
  status: string;
  source: string;
  at: string;
};

type TicketRow = {
  id: string;
  name: string;
  phone: string;
  subject: string;
  status: string;
};

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  area: string;
  address: string;
  status: 'OUT_OF_ZONE';
};

/** Calendar date as stored: UTC midnight for the business date. */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function inclusiveDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return 0;
  }
  return Math.round((end - start) / 86_400_000) + 1;
}


@Controller('customers')
export class CustomersController {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ImportService) private readonly imports: ImportService,
  ) {}

  @Post('import')
  @RequirePermission('users.write')
  importCustomers(@Body() body: unknown): Promise<ImportReport> {
    const parsed = parseBody(
      z.object({
        csv: z.string().trim().min(1).max(2_000_000),
        dryRun: z.boolean().optional(),
      }),
      body,
    );
    return this.imports.run(parsed.csv, parsed.dryRun ?? true);
  }

  @Get()
  @RequirePermission('support.read')
  async list(): Promise<{ subscriptions: SubscriptionRow[]; leads: LeadRow[]; changes: ChangeRow[]; tickets: TicketRow[] }> {
    const today = businessDateIso(new Date());
    const customers = await this.prisma.customer.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'PAUSED'] } },
          include: {
            product: true,
            address: { include: { zone: true } },
            deliveries: true,
            changes: { orderBy: { createdAt: 'desc' }, take: 5 },
          },
          orderBy: { updatedAt: 'desc' },
          take: 1,
        },
        tickets: { where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take: 3 },
        invoices: { select: { id: true, status: true, total: true, carriedAt: true } },
        payments: { select: { status: true, amount: true, invoiceId: true } },
      },
    });
    const subscriptions: SubscriptionRow[] = [];
    const changes: ChangeRow[] = [];
    const tickets: TicketRow[] = [];
    for (const customer of customers) {
      const subscription = customer.subscriptions[0];
      if (subscription && (subscription.status === 'ACTIVE' || subscription.status === 'PAUSED')) {
        const upcoming = subscription.deliveries
          .filter((delivery) => dateOnly(delivery.date) >= today)
          .sort((left, right) => dateOnly(left.date).localeCompare(dateOnly(right.date)))[0];
        subscriptions.push({
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          zone: subscription.address.zone.name,
          product: `${subscription.product.name} ${subscription.product.unit}`,
          qtyPerDay: subscription.qtyPerDay,
          slot: subscription.slot,
          startDate: dateOnly(subscription.startDate),
          status: subscription.status,
          nextDate: upcoming ? dateOnly(upcoming.date) : null,
          nextStatus: upcoming ? upcoming.status : null,
          balancePaisa: balanceDue(
            customer.invoices.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: invoice.carriedAt !== null })),
            customer.payments,
          ),
        });
        for (const change of subscription.changes) {
          changes.push({
            id: change.id,
            name: customer.name,
            phone: customer.phone,
            qtyPerDay: change.qtyPerDay,
            slot: change.slot,
            status: change.status,
            source: change.source,
            at: change.createdAt.toISOString(),
          });
        }
      }
      for (const ticket of customer.tickets) {
        tickets.push({
          id: ticket.id,
          name: customer.name,
          phone: customer.phone,
          subject: ticket.subject,
          status: ticket.status,
        });
      }
    }
    changes.sort((left, right) => right.at.localeCompare(left.at));
    const leads = await this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
    return {
      subscriptions,
      changes: changes.slice(0, 30),
      tickets,
      leads: leads.map((lead) => ({
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        area: lead.area,
        address: lead.addressText,
        status: lead.status,
      })),
    };
  }

  @Get('export')
  @RequirePermission('support.read')
  async exportCustomers(): Promise<{ csv: string }> {
    const customers = await this.prisma.customer.findMany({
      orderBy: { name: 'asc' },
      select: { name: true, phone: true, status: true, language: true },
    });
    const lines = ['name,phone,status,language', ...customers.map((customer) => [customer.name, customer.phone, customer.status, customer.language].map(csvCell).join(','))];
    return { csv: lines.join('\n') };
  }

  @Get(':id')
  @RequirePermission('support.read')
  async profile(@Param('id') id: string): Promise<Profile> {
    const now = new Date();
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        addresses: { include: { zone: true } },
        subscriptions: {
          include: { product: true, changes: { orderBy: { createdAt: 'desc' } }, deliveries: true, pauses: { orderBy: { fromDate: 'desc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        invoices: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { createdAt: 'desc' } },
        tickets: {
          include: { assignee: true, messages: { orderBy: { createdAt: 'asc' }, include: { author: true } } },
          orderBy: { createdAt: 'desc' },
        },
        conversations: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { messages: { orderBy: { createdAt: 'asc' }, take: 100 } },
        },
        wallet: { include: { entries: { orderBy: { createdAt: 'desc' }, take: 20 } } },
        orders: { orderBy: { createdAt: 'desc' }, take: 20 },
        ratings: { orderBy: { createdAt: 'desc' }, take: 20 },
        deviceTokens: { orderBy: { createdAt: 'desc' }, take: 10 },
        sessions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const conversation = customer.conversations[0];
    const inbound = conversation?.messages.filter((message) => message.direction === 'INBOUND').at(-1);
    const allDeliveries = customer.subscriptions.flatMap((subscription) => subscription.deliveries);
    const deliveries = [...allDeliveries].sort((left, right) => dateOnly(right.date).localeCompare(dateOnly(left.date))).slice(0, 40);
    const pausedDays = customer.subscriptions.reduce(
      (sum, subscription) => sum + subscription.pauses.reduce((days, pause) => days + inclusiveDays(dateOnly(pause.fromDate), dateOnly(pause.toDate)), 0),
      0,
    );
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      language: customer.language,
      status: customer.status,
      balancePaisa: balanceDue(
        customer.invoices.map((invoice) => ({ id: invoice.id, status: invoice.status, total: invoice.total, carried: invoice.carriedAt !== null })),
        customer.payments,
      ),
      handoff: conversation?.handoffState ?? 'BOT',
      windowOpen: serviceWindowOpen(inbound?.createdAt ?? null, now),
      conversationId: conversation?.id ?? null,
      whatsapp: customer.whatsappOptIn,
      since: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(customer.createdAt),
      counts: {
        delivered: allDeliveries.filter((delivery) => delivery.status === 'DELIVERED').length,
        missed: allDeliveries.filter((delivery) => delivery.status === 'MISSED').length,
        pausedDays,
      },
      addresses: customer.addresses.map((address) => ({
        id: address.id,
        label: address.label,
        text: address.text,
        zone: address.zone.name,
        instructions: address.instructions ?? '',
      })),
      subscriptions: customer.subscriptions.map((subscription) => ({
        id: subscription.id,
        product: `${subscription.product.name} ${subscription.product.unit}`,
        qtyPerDay: subscription.qtyPerDay,
        slot: subscription.slot,
        status: subscription.status,
        startDate: dateOnly(subscription.startDate),
        pauses: subscription.pauses.map((pause) => ({ from: dateOnly(pause.fromDate), to: dateOnly(pause.toDate) })),
        changes: subscription.changes.map((change) => ({
          id: change.id,
          qtyPerDay: change.qtyPerDay,
          slot: change.slot,
          status: change.status,
          source: change.source,
          at: change.createdAt.toISOString(),
        })),
      })),
      deliveries: deliveries.map((delivery) => ({
        id: delivery.id,
        date: dateOnly(delivery.date),
        slot: delivery.slot,
        qty: delivery.qty,
        status: delivery.status,
      })),
      invoices: customer.invoices.map((invoice) => ({
        id: invoice.id,
        periodStart: dateOnly(invoice.periodStart),
        periodEnd: dateOnly(invoice.periodEnd),
        total: invoice.total,
        status: invoice.status,
      })),
      payments: customer.payments.map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        method: payment.method,
        status: payment.status,
        invoiceId: payment.invoiceId,
        proof: payment.proofFileId !== null,
        at: payment.createdAt.toISOString(),
      })),
      tickets: customer.tickets.map((ticket) => ({
        id: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        category: ticket.category,
        priority: ticket.priority,
        assignee: ticket.assignee?.name ?? '',
        slaDueAt: ticket.slaDueAt ? ticket.slaDueAt.toISOString() : null,
        overdue: slaOverdue(ticket.slaDueAt, now),
        at: ticket.createdAt.toISOString(),
        notes: ticket.messages.map((message) => ({
          id: message.id,
          body: message.body,
          author: message.author?.name ?? '',
          at: message.createdAt.toISOString(),
          internal: message.internal,
        })),
      })),
      messages: (conversation?.messages ?? []).map((message) => ({
        id: message.id,
        direction: message.direction,
        body: message.body,
        at: message.createdAt.toISOString(),
      })),
      wallet: customer.wallet
        ? {
            id: customer.wallet.id,
            balance: customer.wallet.balance,
            entries: customer.wallet.entries.map((entry) => ({
              id: entry.id,
              amount: entry.amount,
              type: entry.type,
              at: entry.createdAt.toISOString(),
            })),
          }
        : null,
      orders: customer.orders.map((order) => ({
        id: order.id,
        date: dateOnly(order.date),
        status: order.status,
        total: order.total,
      })),
      ratings: customer.ratings.map((rating) => ({
        id: rating.id,
        stars: rating.stars,
        comment: rating.comment ?? '',
        at: rating.createdAt.toISOString(),
      })),
      devices: customer.deviceTokens.map((token) => ({
        id: token.id,
        platform: token.platform,
        at: token.createdAt.toISOString(),
      })),
      lastSignIn: customer.sessions[0] ? customer.sessions[0].createdAt.toISOString() : null,
    };
  }
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

type Profile = {
  id: string;
  name: string;
  phone: string;
  language: string;
  status: string;
  balancePaisa: number;
  handoff: string;
  windowOpen: boolean;
  conversationId: string | null;
  whatsapp: boolean;
  since: string;
  counts: { delivered: number; missed: number; pausedDays: number };
  addresses: { id: string; label: string; text: string; zone: string; instructions: string }[];
  subscriptions: {
    id: string;
    product: string;
    qtyPerDay: number;
    slot: string;
    status: string;
    startDate: string;
    pauses: { from: string; to: string }[];
    changes: { id: string; qtyPerDay: number; slot: string; status: string; source: string; at: string }[];
  }[];
  deliveries: { id: string; date: string; slot: string; qty: number; status: string }[];
  invoices: { id: string; periodStart: string; periodEnd: string; total: number; status: string }[];
  payments: { id: string; amount: number; method: string; status: string; invoiceId: string | null; proof: boolean; at: string }[];
  tickets: {
    id: string;
    subject: string;
    status: string;
    category: string;
    priority: string;
    assignee: string;
    slaDueAt: string | null;
    overdue: boolean;
    at: string;
    notes: { id: string; body: string; author: string; at: string; internal: boolean }[];
  }[];
  messages: { id: string; direction: string; body: string; at: string }[];
  wallet: { id: string; balance: number; entries: { id: string; amount: number; type: string; at: string }[] } | null;
  orders: { id: string; date: string; status: string; total: number }[];
  ratings: { id: string; stars: number; comment: string; at: string }[];
  devices: { id: string; platform: string; at: string }[];
  lastSignIn: string | null;
};
