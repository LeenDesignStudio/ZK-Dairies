import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { FROM_WHATSAPP } from '../whatsapp/store.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { slaDueAt, slaOverdue } from './handoff.js';
import { statusAfterReply, ticketStats, type TicketCategory, type TicketPriority, type TicketStatus } from './tickets.js';

const SLA_KEY = 'ticket.slaHours';
const OWNER_ROLES = ['SUPPORT_AGENT', 'SUPER_ADMIN', 'OPS_MANAGER', 'BILLING'] as const;
const STAT_DAYS = 30;

export type TicketRow = {
  id: string;
  number: number;
  customerId: string;
  name: string;
  phone: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  priority: TicketPriority;
  assigneeId: string | null;
  assignee: string;
  slaDueAt: string | null;
  overdue: boolean;
  at: string;
};

export type TicketLine = { id: string; body: string; author: string; from: 'CUSTOMER' | 'STAFF'; internal: boolean; at: string };

export type TicketDetail = TicketRow & { messages: TicketLine[]; notes: TicketLine[]; windowOpen: boolean };

export type TicketInput = { customerId: string; subject: string; category: TicketCategory; priority: TicketPriority; body: string; assigneeId?: string };

export type TicketPatch = { status?: TicketStatus; assigneeId?: string | null; priority?: TicketPriority; category?: TicketCategory };

/** What happened to the WhatsApp copy of a reply. The reply itself is always saved. */
export type ReplyDelivery = 'SENT' | 'WINDOW_CLOSED' | 'FAILED';

type Stored = {
  id: string;
  number: number;
  customerId: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  priority: TicketPriority;
  assigneeId: string | null;
  slaDueAt: Date | null;
  createdAt: Date;
  customer: { name: string; phone: string };
  assignee: { name: string } | null;
};

const people = { customer: { select: { name: true, phone: true } }, assignee: { select: { name: true } } } as const;

@Injectable()
export class TicketsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async board(now = new Date()) {
    const since = new Date(now.getTime() - STAT_DAYS * 86_400_000);
    const open = ['OPEN', 'IN_PROGRESS', 'WAITING'] as const;
    const [tickets, agents] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { OR: [{ status: { in: [...open] } }, { updatedAt: { gte: since } }] },
        include: people,
        orderBy: { number: 'desc' },
        take: 1000,
      }),
      this.agents(),
    ]);
    return {
      stats: ticketStats(tickets, now, new Date(`${businessDateIso(now)}T00:00:00+05:00`)),
      rows: tickets.map((ticket) => toRow(ticket, now)),
      agents,
    };
  }

  agents(): Promise<{ id: string; name: string }[]> {
    return this.prisma.user.findMany({
      where: { active: true, roles: { some: { role: { code: { in: [...OWNER_ROLES] } } } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async rows(now: Date): Promise<TicketRow[]> {
    const tickets = await this.prisma.ticket.findMany({ include: people, orderBy: { updatedAt: 'desc' }, take: 50 });
    return tickets.map((ticket) => toRow(ticket, now));
  }

  async create(input: TicketInput, authorUserId: string, now = new Date()): Promise<{ id: string; number: number }> {
    if (!(await this.prisma.customer.findUnique({ where: { id: input.customerId }, select: { id: true } }))) {
      throw new NotFoundException('Customer not found');
    }
    await this.checkOwner(input.assigneeId);
    const ticket = await this.prisma.ticket.create({
      data: {
        customerId: input.customerId,
        subject: input.subject,
        category: input.category,
        priority: input.priority,
        assigneeId: input.assigneeId ?? null,
        slaDueAt: slaDueAt(await this.slaHours(), now),
        // What staff wrote down about the call. The customer app shows only replies.
        messages: { create: { body: input.body, internal: true, authorUserId } },
      },
    });
    return { id: ticket.id, number: ticket.number };
  }

  async summary(id: string): Promise<{ status: string; priority: string; category: string; owner: string }> {
    const ticket = await this.find(id);
    return { status: ticket.status, priority: ticket.priority, category: ticket.category, owner: ticket.assignee?.name ?? '' };
  }

  async update(id: string, patch: TicketPatch): Promise<{ id: string; status: string; priority: string; category: string; owner: string }> {
    await this.find(id);
    await this.checkOwner(patch.assigneeId);
    await this.prisma.ticket.update({ where: { id }, data: patch });
    return { id, ...(await this.summary(id)) };
  }

  async note(id: string, body: string, authorUserId: string): Promise<{ id: string }> {
    await this.find(id);
    const row = await this.prisma.ticketMessage.create({ data: { ticketId: id, body, internal: true, authorUserId } });
    return { id: row.id };
  }

  /** Saved for the customer app first. The WhatsApp copy goes out only while the 24-hour window is open. */
  async reply(id: string, body: string, wait: boolean, authorUserId: string, now = new Date()): Promise<{ id: string; whatsapp: ReplyDelivery }> {
    const ticket = await this.find(id);
    if (ticket.status === 'CLOSED') {
      throw new BadRequestException('This ticket is closed. Open it again to reply.');
    }
    const [row] = await this.prisma.$transaction([
      this.prisma.ticketMessage.create({ data: { ticketId: id, body, internal: false, authorUserId } }),
      this.prisma.ticket.update({ where: { id }, data: { status: statusAfterReply(ticket.status, wait) } }),
    ]);
    return { id: row.id, whatsapp: await this.copy(ticket, body, now, authorUserId) };
  }

  async detail(id: string, now = new Date()): Promise<TicketDetail> {
    const ticket = await this.find(id);
    const [messages, windowOpen] = await Promise.all([
      this.prisma.ticketMessage.findMany({ where: { ticketId: id }, orderBy: { createdAt: 'asc' }, include: { author: { select: { name: true } } } }),
      this.windowOpen(ticket.customerId, now),
    ]);
    const lines = messages.map(
      (message): TicketLine => ({
        id: message.id,
        body: message.body,
        author: message.author?.name ?? (message.internal ? '' : ticket.customer.name),
        from: message.authorUserId || message.internal ? 'STAFF' : 'CUSTOMER',
        internal: message.internal,
        at: message.createdAt.toISOString(),
      }),
    );
    return { ...toRow(ticket, now), windowOpen, messages: lines, notes: lines.filter((line) => line.internal) };
  }

  private async copy(ticket: Stored, body: string, now: Date, authorUserId?: string): Promise<ReplyDelivery> {
    if (!(await this.windowOpen(ticket.customerId, now))) {
      return 'WINDOW_CLOSED';
    }
    try {
      const sent = await this.outbound.send({ kind: 'text', to: ticket.customer.phone, body }, now);
      if (authorUserId) {
        await this.prisma.message.update({ where: { id: sent.messageId }, data: { authorUserId } });
      }
      return 'SENT';
    } catch (error) {
      console.error(`Ticket reply: ${error instanceof Error ? error.message : 'failed'}`);
      return 'FAILED';
    }
  }

  private async windowOpen(customerId: string, now: Date): Promise<boolean> {
    const inbound = await this.prisma.message.findFirst({
      where: { ...FROM_WHATSAPP, conversation: { customerId } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return serviceWindowOpen(inbound?.createdAt ?? null, now);
  }

  private async find(id: string): Promise<Stored> {
    const ticket = await this.prisma.ticket.findUnique({ where: { id }, include: people });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    return ticket;
  }

  private async checkOwner(id: string | null | undefined): Promise<void> {
    if (id && !(await this.agents()).some((agent) => agent.id === id)) {
      throw new BadRequestException('Assignee not found');
    }
  }

  private async slaHours(): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key: SLA_KEY } });
    return typeof row?.value === 'number' ? row.value : 24;
  }
}

function toRow(ticket: Stored, now: Date): TicketRow {
  const done = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  return {
    id: ticket.id,
    number: ticket.number,
    customerId: ticket.customerId,
    name: ticket.customer.name,
    phone: ticket.customer.phone,
    subject: ticket.subject,
    status: ticket.status,
    category: ticket.category,
    priority: ticket.priority,
    assigneeId: ticket.assigneeId,
    assignee: ticket.assignee?.name ?? '',
    slaDueAt: ticket.slaDueAt?.toISOString() ?? null,
    overdue: !done && slaOverdue(ticket.slaDueAt, now),
    at: ticket.createdAt.toISOString(),
  };
}
