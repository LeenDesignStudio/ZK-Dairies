import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { handoffAfter, slaDueAt, slaOverdue, type Handoff } from './handoff.js';

const SLA_KEY = 'ticket.slaHours';

export type WaitingRow = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  lastBody: string;
  lastAt: string | null;
  windowOpen: boolean;
  handoff: string;
};

export type TicketRow = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  subject: string;
  status: string;
  category: string;
  priority: string;
  assigneeId: string | null;
  assignee: string;
  slaDueAt: string | null;
  overdue: boolean;
};

export type Inbox = {
  waiting: WaitingRow[];
  chats: WaitingRow[];
  tickets: TicketRow[];
  templates: { name: string; language: string }[];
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
  messages: { id: string; direction: string; body: string; at: string }[];
};

export type TicketDetail = {
  id: string;
  notes: { id: string; body: string; author: string; at: string }[];
};

type ReplyInput = {
  body?: string;
  templateName?: string;
  language?: string;
  variables?: string[];
};

type TicketInput = {
  customerId: string;
  subject: string;
  category: 'COMPLAINT' | 'DELIVERY' | 'BILLING' | 'OTHER';
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  body: string;
};

type TicketPatch = {
  status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  assigneeId?: string | null;
  priority?: 'LOW' | 'NORMAL' | 'HIGH';
  category?: 'COMPLAINT' | 'DELIVERY' | 'BILLING' | 'OTHER';
};

function asHandoff(value: string): Handoff {
  return value === 'HUMAN' ? 'HUMAN' : 'BOT';
}

@Injectable()
export class SupportService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async inbox(now = new Date()): Promise<Inbox> {
    const conversations = await this.prisma.conversation.findMany({
      include: {
        customer: true,
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
      take: 80,
    });
    const chats: WaitingRow[] = [];
    for (const conversation of conversations) {
      const latest = conversation.messages[0];
      chats.push({
        id: conversation.id,
        customerId: conversation.customerId,
        name: conversation.customer.name,
        phone: conversation.customer.phone,
        lastBody: latest?.body ?? '',
        lastAt: latest ? latest.createdAt.toISOString() : null,
        windowOpen: await this.windowOpen(conversation.id, now),
        handoff: conversation.handoffState,
      });
    }
    const tickets = await this.prisma.ticket.findMany({
      include: { customer: true, assignee: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    const templates = await this.prisma.messageTemplate.findMany({
      where: { approved: true },
      orderBy: { name: 'asc' },
    });
    const agents = await this.prisma.user.findMany({
      where: { active: true, roles: { some: { role: { code: { in: ['SUPPORT_AGENT', 'SUPER_ADMIN'] } } } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    const customers = await this.prisma.customer.findMany({
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return {
      waiting: chats.filter((chat) => chat.handoff === 'HUMAN'),
      chats,
      tickets: tickets.map((ticket) => ({
        id: ticket.id,
        customerId: ticket.customerId,
        name: ticket.customer.name,
        phone: ticket.customer.phone,
        subject: ticket.subject,
        status: ticket.status,
        category: ticket.category,
        priority: ticket.priority,
        assigneeId: ticket.assigneeId,
        assignee: ticket.assignee?.name ?? '',
        slaDueAt: ticket.slaDueAt ? ticket.slaDueAt.toISOString() : null,
        overdue: slaOverdue(ticket.slaDueAt, now),
      })),
      templates: templates.map((template) => ({ name: template.name, language: template.language })),
      agents,
      customers,
    };
  }

  async thread(id: string, now = new Date()): Promise<Thread> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: {
        customer: true,
        messages: { orderBy: { createdAt: 'asc' }, take: 100 },
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return {
      id: conversation.id,
      customerId: conversation.customerId,
      name: conversation.customer.name,
      phone: conversation.customer.phone,
      handoff: conversation.handoffState,
      windowOpen: await this.windowOpen(conversation.id, now),
      messages: conversation.messages.map((message) => ({
        id: message.id,
        direction: message.direction,
        body: message.body,
        at: message.createdAt.toISOString(),
      })),
    };
  }

  async reply(id: string, input: ReplyInput, now = new Date()): Promise<{ messageId: string }> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
      include: { customer: true },
    });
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

  async createTicket(input: TicketInput, now = new Date()): Promise<{ id: string }> {
    const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const ticket = await this.prisma.ticket.create({
      data: {
        customerId: input.customerId,
        subject: input.subject,
        category: input.category,
        priority: input.priority,
        slaDueAt: slaDueAt(await this.slaHours(), now),
        messages: { create: { body: input.body, internal: false } },
      },
    });
    return { id: ticket.id };
  }

  async updateTicket(id: string, patch: TicketPatch): Promise<{ id: string }> {
    const ticket = await this.prisma.ticket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    if (patch.assigneeId) {
      const agent = await this.prisma.user.findUnique({ where: { id: patch.assigneeId } });
      if (!agent) {
        throw new BadRequestException('Assignee not found');
      }
    }
    await this.prisma.ticket.update({
      where: { id },
      data: {
        status: patch.status,
        priority: patch.priority,
        category: patch.category,
        assigneeId: patch.assigneeId === undefined ? undefined : patch.assigneeId,
      },
    });
    return { id };
  }

  async addNote(id: string, body: string, authorUserId: string): Promise<{ id: string }> {
    const ticket = await this.prisma.ticket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    const note = await this.prisma.ticketMessage.create({
      data: { ticketId: id, body, internal: true, authorUserId },
    });
    return { id: note.id };
  }

  async notes(id: string): Promise<TicketDetail> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: 'asc' }, include: { author: true } } },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    return {
      id: ticket.id,
      notes: ticket.messages
        .filter((message) => message.internal)
        .map((message) => ({
          id: message.id,
          body: message.body,
          author: message.author?.name ?? '',
          at: message.createdAt.toISOString(),
        })),
    };
  }

  private async windowOpen(conversationId: string, now: Date): Promise<boolean> {
    const inbound = await this.prisma.message.findFirst({
      where: { conversationId, direction: 'INBOUND' },
      orderBy: { createdAt: 'desc' },
    });
    return serviceWindowOpen(inbound?.createdAt ?? null, now);
  }

  private async slaHours(): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key: SLA_KEY } });
    return typeof row?.value === 'number' ? row.value : 24;
  }
}
