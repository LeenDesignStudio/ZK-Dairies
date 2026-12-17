import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { balanceDue } from '../customers/balance.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { FROM_WHATSAPP } from '../whatsapp/store.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { handoffAfter, type Handoff } from './handoff.js';
import { TicketsService, type TicketRow } from './tickets.service.js';

const THREAD_LENGTH = 100;

export type WaitingRow = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  lastBody: string;
  lastAt: string | null;
  windowOpen: boolean;
  handoff: string;
  ticket: { id: string; number: number; category: string; assigneeId: string | null } | null;
};

export type Inbox = {
  waiting: WaitingRow[];
  chats: WaitingRow[];
  tickets: TicketRow[];
  templates: { name: string; language: string; body: string; variables: string[] }[];
  agents: { id: string; name: string }[];
  customers: { id: string; name: string; phone: string }[];
};

export type Thread = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  handoff: string;
  windowOpen: boolean;
  /** `author` is the staff member who wrote an outbound message; empty means the bot or an automatic notice. */
  messages: { id: string; direction: string; body: string; at: string; status: string; author: string | null }[];
  zone: string;
  plan: { qty: number; unit: string; slot: string; status: string; pause: { from: string; to: string } | null } | null;
  balance: number;
  invoice: { id: string; number: number; pending: boolean } | null;
  tickets: { id: string; number: number; category: string; status: string }[];
};

type ReplyInput = { body?: string; templateName?: string; language?: string; variables?: string[] };

const isoOf = (value: Date): string => value.toISOString().slice(0, 10);

function asHandoff(value: string): Handoff {
  return value === 'HUMAN' ? 'HUMAN' : 'BOT';
}

@Injectable()
export class SupportService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
    @Inject(TicketsService) private readonly tickets: TicketsService,
  ) {}

  async inbox(now = new Date()): Promise<Inbox> {
    const conversations = await this.prisma.conversation.findMany({
      include: {
        customer: {
          select: {
            name: true,
            phone: true,
            tickets: { where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } }, orderBy: { number: 'desc' }, take: 1 },
          },
        },
        messages: { orderBy: { createdAt: 'desc' }, take: 6 },
      },
      orderBy: { updatedAt: 'desc' },
      take: 80,
    });
    const inbound = await this.prisma.message.groupBy({
      by: ['conversationId'],
      where: { ...FROM_WHATSAPP, conversationId: { in: conversations.map((row) => row.id) } },
      _max: { createdAt: true },
    });
    const lastInbound = new Map(inbound.map((row) => [row.conversationId, row._max.createdAt]));
    const chats = conversations
      .map((conversation): WaitingRow => {
        const latest = conversation.messages[0];
        // The list shows what the customer last said, which is what an agent needs to see first.
        const said = conversation.messages.find((message) => message.direction === 'INBOUND') ?? latest;
        const ticket = conversation.customer.tickets[0];
        return {
          id: conversation.id,
          customerId: conversation.customerId,
          name: conversation.customer.name,
          phone: conversation.customer.phone,
          lastBody: said?.body ?? '',
          lastAt: latest ? latest.createdAt.toISOString() : null,
          windowOpen: serviceWindowOpen(lastInbound.get(conversation.id) ?? null, now),
          handoff: conversation.handoffState,
          ticket: ticket ? { id: ticket.id, number: ticket.number, category: ticket.category, assigneeId: ticket.assigneeId } : null,
        };
      })
      .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
    const [tickets, templates, agents, customers] = await Promise.all([
      this.tickets.rows(now),
      this.prisma.messageTemplate.findMany({ where: { approved: true }, orderBy: { name: 'asc' } }),
      this.tickets.agents(),
      this.prisma.customer.findMany({ select: { id: true, name: true, phone: true }, orderBy: { name: 'asc' }, take: 2000 }),
    ]);
    return {
      waiting: chats.filter((chat) => chat.handoff === 'HUMAN'),
      chats,
      tickets,
      templates: templates.map((template) => ({
        name: template.name,
        language: template.language,
        body: template.body ?? '',
        variables: Array.isArray(template.variables) ? template.variables.filter((item): item is string => typeof item === 'string') : [],
      })),
      agents,
      customers,
    };
  }

  async thread(id: string, now = new Date()): Promise<Thread> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: 'desc' }, take: THREAD_LENGTH, include: { author: { select: { name: true } } } },
        customer: {
          include: {
            addresses: { include: { zone: true }, take: 1 },
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'PAUSED'] } },
              include: { product: true, pauses: { orderBy: { fromDate: 'asc' } } },
              orderBy: { updatedAt: 'desc' },
              take: 1,
            },
            invoices: { orderBy: { createdAt: 'desc' } },
            payments: { select: { status: true, amount: true, invoiceId: true } },
            tickets: { where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } }, orderBy: { number: 'desc' } },
          },
        },
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    const { customer } = conversation;
    const plan = customer.subscriptions[0];
    const today = businessDateIso(now);
    const pause = plan?.pauses.find((row) => isoOf(row.toDate) >= today);
    const invoice = customer.invoices.find((row) => row.kind === 'INVOICE' && row.status === 'ISSUED' && row.carriedAt === null);
    return {
      id: conversation.id,
      customerId: conversation.customerId,
      name: customer.name,
      phone: customer.phone,
      handoff: conversation.handoffState,
      windowOpen: await this.windowOpen(conversation.id, now),
      messages: conversation.messages.reverse().map((message) => ({
        id: message.id,
        direction: message.direction,
        body: message.body,
        at: message.createdAt.toISOString(),
        status: message.status,
        author: message.author?.name ?? null,
      })),
      zone: customer.addresses[0]?.zone.name ?? '',
      plan: plan
        ? {
            qty: plan.qtyPerDay,
            unit: plan.product.unit,
            slot: plan.slot,
            status: plan.status,
            pause: pause ? { from: isoOf(pause.fromDate), to: isoOf(pause.toDate) } : null,
          }
        : null,
      balance: balanceDue(
        customer.invoices.map((row) => ({ id: row.id, status: row.status, total: row.total, carried: row.carriedAt !== null })),
        customer.payments,
      ),
      invoice: invoice
        ? {
            id: invoice.id,
            number: invoice.number,
            pending: customer.payments.some((row) => row.invoiceId === invoice.id && row.status === 'PENDING'),
          }
        : null,
      tickets: customer.tickets.map((row) => ({ id: row.id, number: row.number, category: row.category, status: row.status })),
    };
  }

  async reply(id: string, input: ReplyInput, authorUserId?: string, now = new Date()): Promise<{ messageId: string }> {
    const conversation = await this.prisma.conversation.findUnique({ where: { id }, include: { customer: true } });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    const hasBody = Boolean(input.body);
    const hasTemplate = Boolean(input.templateName);
    if (hasBody === hasTemplate) {
      throw new BadRequestException('Send a message or a template');
    }
    if (hasTemplate && !input.language) {
      throw new BadRequestException('A template needs a language');
    }
    const sent = hasTemplate
      ? await this.outbound.send(
          {
            kind: 'template',
            to: conversation.customer.phone,
            name: input.templateName ?? '',
            language: input.language ?? '',
            variables: input.variables ?? [],
          },
          now,
        )
      : await this.outbound.send({ kind: 'text', to: conversation.customer.phone, body: input.body ?? '' }, now);
    if (authorUserId) {
      await this.prisma.message.update({ where: { id: sent.messageId }, data: { authorUserId } });
    }
    await this.prisma.conversation.update({
      where: { id },
      data: { handoffState: handoffAfter(asHandoff(conversation.handoffState), 'stay') },
    });
    return sent;
  }

  async returnToBot(id: string): Promise<{ handoff: Handoff }> {
    const conversation = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    const handoff = handoffAfter(asHandoff(conversation.handoffState), 'return');
    await this.prisma.conversation.update({ where: { id }, data: { handoffState: handoff } });
    return { handoff };
  }

  /** Ends the chat: its open tickets are resolved and the bot answers from here. */
  async resolve(id: string): Promise<{ handoff: Handoff; resolved: number }> {
    const { handoff } = await this.returnToBot(id);
    const conversation = await this.prisma.conversation.findUniqueOrThrow({ where: { id }, select: { customerId: true } });
    const tickets = await this.prisma.ticket.updateMany({
      where: { customerId: conversation.customerId, status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } },
      data: { status: 'RESOLVED' },
    });
    return { handoff, resolved: tickets.count };
  }

  private async windowOpen(conversationId: string, now: Date): Promise<boolean> {
    const inbound = await this.prisma.message.findFirst({
      where: { ...FROM_WHATSAPP, conversationId },
      orderBy: { createdAt: 'desc' },
    });
    return serviceWindowOpen(inbound?.createdAt ?? null, now);
  }
}
