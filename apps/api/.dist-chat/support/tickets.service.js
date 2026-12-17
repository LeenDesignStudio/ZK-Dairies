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
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { FROM_WHATSAPP } from '../whatsapp/store.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { slaDueAt, slaOverdue } from './handoff.js';
import { statusAfterReply, ticketStats } from './tickets.js';
const SLA_KEY = 'ticket.slaHours';
const OWNER_ROLES = ['SUPPORT_AGENT', 'SUPER_ADMIN', 'OPS_MANAGER', 'BILLING'];
const STAT_DAYS = 30;
const people = { customer: { select: { name: true, phone: true } }, assignee: { select: { name: true } } };
let TicketsService = class TicketsService {
    prisma;
    outbound;
    constructor(prisma, outbound) {
        this.prisma = prisma;
        this.outbound = outbound;
    }
    async board(now = new Date()) {
        const since = new Date(now.getTime() - STAT_DAYS * 86_400_000);
        const open = ['OPEN', 'IN_PROGRESS', 'WAITING'];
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
    agents() {
        return this.prisma.user.findMany({
            where: { active: true, roles: { some: { role: { code: { in: [...OWNER_ROLES] } } } } },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        });
    }
    async rows(now) {
        const tickets = await this.prisma.ticket.findMany({ include: people, orderBy: { updatedAt: 'desc' }, take: 50 });
        return tickets.map((ticket) => toRow(ticket, now));
    }
    async create(input, authorUserId, now = new Date()) {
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
    async summary(id) {
        const ticket = await this.find(id);
        return { status: ticket.status, priority: ticket.priority, category: ticket.category, owner: ticket.assignee?.name ?? '' };
    }
    async update(id, patch) {
        await this.find(id);
        await this.checkOwner(patch.assigneeId);
        await this.prisma.ticket.update({ where: { id }, data: patch });
        return { id, ...(await this.summary(id)) };
    }
    async note(id, body, authorUserId) {
        await this.find(id);
        const row = await this.prisma.ticketMessage.create({ data: { ticketId: id, body, internal: true, authorUserId } });
        return { id: row.id };
    }
    /** Saved for the customer app first. The WhatsApp copy goes out only while the 24-hour window is open. */
    async reply(id, body, wait, authorUserId, now = new Date()) {
        const ticket = await this.find(id);
        if (ticket.status === 'CLOSED') {
            throw new BadRequestException('This ticket is closed. Open it again to reply.');
        }
        const [row] = await this.prisma.$transaction([
            this.prisma.ticketMessage.create({ data: { ticketId: id, body, internal: false, authorUserId } }),
            this.prisma.ticket.update({ where: { id }, data: { status: statusAfterReply(ticket.status, wait) } }),
        ]);
        return { id: row.id, whatsapp: await this.copy(ticket, body, now) };
    }
    async detail(id, now = new Date()) {
        const ticket = await this.find(id);
        const [messages, windowOpen] = await Promise.all([
            this.prisma.ticketMessage.findMany({ where: { ticketId: id }, orderBy: { createdAt: 'asc' }, include: { author: { select: { name: true } } } }),
            this.windowOpen(ticket.customerId, now),
        ]);
        const lines = messages.map((message) => ({
            id: message.id,
            body: message.body,
            author: message.author?.name ?? (message.internal ? '' : ticket.customer.name),
            from: message.authorUserId || message.internal ? 'STAFF' : 'CUSTOMER',
            internal: message.internal,
            at: message.createdAt.toISOString(),
        }));
        return { ...toRow(ticket, now), windowOpen, messages: lines, notes: lines.filter((line) => line.internal) };
    }
    async copy(ticket, body, now) {
        if (!(await this.windowOpen(ticket.customerId, now))) {
            return 'WINDOW_CLOSED';
        }
        try {
            await this.outbound.send({ kind: 'text', to: ticket.customer.phone, body }, now);
            return 'SENT';
        }
        catch (error) {
            console.error(`Ticket reply: ${error instanceof Error ? error.message : 'failed'}`);
            return 'FAILED';
        }
    }
    async windowOpen(customerId, now) {
        const inbound = await this.prisma.message.findFirst({
            where: { ...FROM_WHATSAPP, conversation: { customerId } },
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
        });
        return serviceWindowOpen(inbound?.createdAt ?? null, now);
    }
    async find(id) {
        const ticket = await this.prisma.ticket.findUnique({ where: { id }, include: people });
        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }
        return ticket;
    }
    async checkOwner(id) {
        if (id && !(await this.agents()).some((agent) => agent.id === id)) {
            throw new BadRequestException('Assignee not found');
        }
    }
    async slaHours() {
        const row = await this.prisma.setting.findUnique({ where: { key: SLA_KEY } });
        return typeof row?.value === 'number' ? row.value : 24;
    }
};
TicketsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(WhatsAppOutbound)),
    __metadata("design:paramtypes", [PrismaClient,
        WhatsAppOutbound])
], TicketsService);
export { TicketsService };
function toRow(ticket, now) {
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
//# sourceMappingURL=tickets.service.js.map