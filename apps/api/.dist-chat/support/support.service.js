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
import { balanceDue } from '../customers/balance.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { FROM_WHATSAPP } from '../whatsapp/store.js';
import { serviceWindowOpen } from '../whatsapp/window.js';
import { handoffAfter } from './handoff.js';
import { TicketsService } from './tickets.service.js';
const THREAD_LENGTH = 100;
const isoOf = (value) => value.toISOString().slice(0, 10);
function asHandoff(value) {
    return value === 'HUMAN' ? 'HUMAN' : 'BOT';
}
let SupportService = class SupportService {
    prisma;
    outbound;
    tickets;
    constructor(prisma, outbound, tickets) {
        this.prisma = prisma;
        this.outbound = outbound;
        this.tickets = tickets;
    }
    async inbox(now = new Date()) {
        const conversations = await this.prisma.conversation.findMany({
            include: {
                customer: {
                    select: {
                        name: true,
                        phone: true,
                        tickets: { where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } }, orderBy: { number: 'desc' }, take: 1 },
                    },
                },
                messages: { orderBy: { createdAt: 'desc' }, take: 1 },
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
            .map((conversation) => {
            const latest = conversation.messages[0];
            const ticket = conversation.customer.tickets[0];
            return {
                id: conversation.id,
                customerId: conversation.customerId,
                name: conversation.customer.name,
                phone: conversation.customer.phone,
                lastBody: latest?.body ?? '',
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
                variables: Array.isArray(template.variables) ? template.variables.filter((item) => typeof item === 'string') : [],
            })),
            agents,
            customers,
        };
    }
    async thread(id, now = new Date()) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { id },
            include: {
                messages: { orderBy: { createdAt: 'desc' }, take: THREAD_LENGTH },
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
            balance: balanceDue(customer.invoices.map((row) => ({ id: row.id, status: row.status, total: row.total, carried: row.carriedAt !== null })), customer.payments),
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
    async reply(id, input, now = new Date()) {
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
            ? await this.outbound.send({
                kind: 'template',
                to: conversation.customer.phone,
                name: input.templateName ?? '',
                language: input.language ?? '',
                variables: input.variables ?? [],
            }, now)
            : await this.outbound.send({ kind: 'text', to: conversation.customer.phone, body: input.body ?? '' }, now);
        await this.prisma.conversation.update({
            where: { id },
            data: { handoffState: handoffAfter(asHandoff(conversation.handoffState), 'stay') },
        });
        return sent;
    }
    async returnToBot(id) {
        const conversation = await this.prisma.conversation.findUnique({ where: { id } });
        if (!conversation) {
            throw new NotFoundException('Conversation not found');
        }
        const handoff = handoffAfter(asHandoff(conversation.handoffState), 'return');
        await this.prisma.conversation.update({ where: { id }, data: { handoffState: handoff } });
        return { handoff };
    }
    /** Ends the chat: its open tickets are resolved and the bot answers from here. */
    async resolve(id) {
        const { handoff } = await this.returnToBot(id);
        const conversation = await this.prisma.conversation.findUniqueOrThrow({ where: { id }, select: { customerId: true } });
        const tickets = await this.prisma.ticket.updateMany({
            where: { customerId: conversation.customerId, status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] } },
            data: { status: 'RESOLVED' },
        });
        return { handoff, resolved: tickets.count };
    }
    async windowOpen(conversationId, now) {
        const inbound = await this.prisma.message.findFirst({
            where: { ...FROM_WHATSAPP, conversationId },
            orderBy: { createdAt: 'desc' },
        });
        return serviceWindowOpen(inbound?.createdAt ?? null, now);
    }
};
SupportService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(WhatsAppOutbound)),
    __param(2, Inject(TicketsService)),
    __metadata("design:paramtypes", [PrismaClient,
        WhatsAppOutbound,
        TicketsService])
], SupportService);
export { SupportService };
//# sourceMappingURL=support.service.js.map