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
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { TOPICS, readTopics } from '../notify/rules.js';
import { parseBody } from '../parse.js';
import { STORAGE } from '../providers/tokens.js';
import { slaDueAt } from '../support/handoff.js';
const PHOTO_BYTES = 2_000_000;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const OPEN_TICKETS = ['OPEN', 'IN_PROGRESS', 'WAITING'];
const profileSchema = z
    .object({
    name: z.string().trim().min(2).max(80),
    email: z.union([z.literal(''), z.string().trim().email().max(120)]),
    language: z.enum(['EN', 'UR']),
})
    .partial();
const photoSchema = z.object({
    base64: z.string().trim().min(1).max(3_000_000),
    contentType: z.string().trim().max(60),
});
const switches = z.object({ push: z.boolean(), sms: z.boolean(), whatsapp: z.boolean() });
const topicSchema = z.object({ topic: z.enum(TOPICS), channels: switches });
const readSchema = z.object({ id: z.string().min(1).optional() });
const ticketSchema = z.object({
    body: z.string().trim().min(1).max(1000),
    category: z.enum(['MISSED_DELIVERY', 'QUALITY', 'BILLING', 'RIDER', 'ADDRESS', 'OTHER']).optional(),
    deliveryId: z.string().min(1).optional(),
});
const replySchema = z.object({ body: z.string().trim().min(1).max(1000) });
const point = { lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) };
const wanted = { qty: z.number().int().min(1).max(20).optional(), unit: z.string().trim().max(20).optional(), slot: z.enum(['MORNING', 'EVENING']).optional() };
const leadSchema = z.object({
    signUpToken: z.string().optional(),
    name: z.string().trim().min(2).max(80).optional(),
    text: z.string().trim().min(3).max(200),
    area: z.string().trim().min(2).max(80),
    ...point,
    ...wanted,
});
let AccountService = class AccountService {
    prisma;
    customers;
    storage;
    constructor(prisma, customers, storage) {
        this.prisma = prisma;
        this.customers = customers;
        this.storage = storage;
    }
    async profile(header) {
        const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: await this.customers.customerId(header) } });
        return {
            name: customer.name,
            phone: customer.phone,
            email: customer.contactEmail ?? '',
            language: customer.language,
            photoUrl: customer.photoKey ? await this.storage.signedUrl(customer.photoKey) : null,
        };
    }
    async update(header, body) {
        const id = await this.customers.customerId(header);
        const input = parseBody(profileSchema, body);
        const saved = await this.prisma.customer.update({
            where: { id },
            data: {
                ...(input.name !== undefined ? { name: input.name } : {}),
                ...(input.language !== undefined ? { language: input.language } : {}),
                ...(input.email !== undefined ? { contactEmail: input.email === '' ? null : input.email } : {}),
            },
        });
        return { language: saved.language };
    }
    async photo(header, body) {
        const id = await this.customers.customerId(header);
        const input = parseBody(photoSchema, body);
        const bytes = Buffer.from(input.base64, 'base64');
        if (!PHOTO_TYPES.has(input.contentType) || bytes.length === 0 || bytes.length > PHOTO_BYTES) {
            throw new BadRequestException('Use a JPEG, PNG, or WebP photo under 2 MB');
        }
        const key = `customers/${id}/${randomUUID()}`;
        await this.storage.put({ key, body: new Uint8Array(bytes), contentType: input.contentType });
        await this.prisma.customer.update({ where: { id }, data: { photoKey: key } });
        return { photoUrl: await this.storage.signedUrl(key) };
    }
    async notifications(header) {
        const customerId = await this.customers.customerId(header);
        const rows = await this.prisma.notification.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 50 });
        return rows.map((row) => ({
            id: row.id,
            event: row.event ?? 'LOW_BALANCE',
            title: row.title,
            body: row.body,
            at: row.createdAt.toISOString(),
            read: row.readAt !== null,
        }));
    }
    async markRead(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(readSchema, body ?? {});
        const done = await this.prisma.notification.updateMany({
            where: { customerId, readAt: null, ...(input.id ? { id: input.id } : {}) },
            data: { readAt: new Date() },
        });
        return { read: done.count };
    }
    async topics(header) {
        const row = await this.prisma.notifyPref.findUnique({ where: { customerId: await this.customers.customerId(header) } });
        const saved = readTopics(row?.topics);
        const on = { push: row?.push ?? true, sms: row?.sms ?? true, whatsapp: row?.whatsapp ?? true };
        return Object.fromEntries(TOPICS.map((topic) => [
            topic,
            {
                push: on.push && saved[topic]?.push !== false,
                sms: on.sms && saved[topic]?.sms !== false,
                whatsapp: on.whatsapp && saved[topic]?.whatsapp !== false,
            },
        ]));
    }
    /** Saving any row moves the customer to per-topic switches, so an old overall "off" becomes an "off" on each topic. */
    async setTopic(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(topicSchema, body);
        const topics = { ...(await this.topics(header)), [input.topic]: input.channels };
        const data = { topics: topics, push: true, sms: true, whatsapp: true };
        await this.prisma.notifyPref.upsert({ where: { customerId }, create: { customerId, ...data }, update: data });
        return topics;
    }
    /** An address outside the zones. Staff see it under leads. */
    async lead(header, body) {
        const input = parseBody(leadSchema, body);
        let phone;
        let name = input.name;
        let customerId = null;
        if (input.signUpToken) {
            phone = await this.customers.signUpPhone(input.signUpToken);
        }
        else {
            const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: await this.customers.customerId(header) } });
            phone = customer.phone;
            name = customer.name;
            customerId = customer.id;
        }
        if (!name) {
            throw new BadRequestException('Enter your name');
        }
        const data = {
            name,
            customerId,
            addressText: input.text,
            area: input.area,
            lat: input.lat.toFixed(6),
            lng: input.lng.toFixed(6),
            ...(input.qty !== undefined ? { wantedQty: input.qty } : {}),
            ...(input.unit !== undefined ? { wantedUnit: input.unit } : {}),
            ...(input.slot !== undefined ? { wantedSlot: input.slot } : {}),
        };
        await this.prisma.lead.upsert({
            where: { phone },
            create: { ...data, phone, status: 'OUT_OF_ZONE', flowToken: `app:${randomUUID()}` },
            update: data,
        });
        return { saved: true };
    }
    async tickets(header) {
        const customerId = await this.customers.customerId(header);
        const rows = await this.prisma.ticket.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take: 30,
            include: { messages: { where: { internal: false }, orderBy: { createdAt: 'desc' }, take: 1, include: { author: true } } },
        });
        return rows.map((row) => ({
            id: row.id,
            number: row.number,
            subject: row.subject,
            status: row.status,
            category: row.category,
            at: row.createdAt.toISOString(),
            updatedAt: (row.messages[0]?.createdAt ?? row.updatedAt).toISOString(),
            lastBy: firstName(row.messages[0]?.author?.name),
        }));
    }
    async ticket(header, id) {
        const customerId = await this.customers.customerId(header);
        const row = await this.prisma.ticket.findFirst({
            where: { id, customerId },
            include: { messages: { where: { internal: false }, orderBy: { createdAt: 'asc' }, include: { author: true } } },
        });
        if (!row) {
            throw new NotFoundException('Not found');
        }
        const last = row.messages.at(-1);
        return {
            id: row.id,
            number: row.number,
            subject: row.subject,
            status: row.status,
            category: row.category,
            at: row.createdAt.toISOString(),
            updatedAt: (last?.createdAt ?? row.updatedAt).toISOString(),
            lastBy: firstName(last?.author?.name),
            messages: row.messages.map((message) => ({
                id: message.id,
                mine: message.authorUserId === null,
                author: firstName(message.author?.name),
                body: message.body,
                at: message.createdAt.toISOString(),
            })),
        };
    }
    async openTicket(header, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(ticketSchema, body);
        if (input.deliveryId) {
            const own = await this.prisma.delivery.findFirst({ where: { id: input.deliveryId, subscription: { customerId } }, select: { id: true } });
            if (!own) {
                throw new NotFoundException('Not found');
            }
        }
        const hours = await this.prisma.setting.findUnique({ where: { key: 'ticket.slaHours' } });
        const ticket = await this.prisma.ticket.create({
            data: {
                customerId,
                subject: input.body.slice(0, 80),
                category: input.category ?? 'OTHER',
                deliveryId: input.deliveryId ?? null,
                slaDueAt: slaDueAt(typeof hours?.value === 'number' ? hours.value : 24, new Date()),
                messages: { create: { body: input.body, internal: false } },
            },
        });
        await this.mirror(customerId, input.body);
        return { id: ticket.id, number: ticket.number };
    }
    async replyTicket(header, id, body) {
        const customerId = await this.customers.customerId(header);
        const input = parseBody(replySchema, body);
        const ticket = await this.prisma.ticket.findFirst({ where: { id, customerId } });
        if (!ticket) {
            throw new NotFoundException('Not found');
        }
        if (!OPEN_TICKETS.includes(ticket.status)) {
            throw new BadRequestException('This request is closed. Open a new one.');
        }
        const message = await this.prisma.ticketMessage.create({ data: { ticketId: id, body: input.body, internal: false } });
        await this.prisma.ticket.update({ where: { id }, data: { status: ticket.status === 'WAITING' ? 'OPEN' : ticket.status } });
        await this.mirror(customerId, input.body);
        return { id: message.id };
    }
    /** Staff work from one inbox, so an app message also lands in the customer's conversation. */
    async mirror(customerId, body) {
        const existing = await this.prisma.conversation.findFirst({ where: { customerId }, select: { id: true } });
        const conversation = existing
            ? await this.prisma.conversation.update({ where: { id: existing.id }, data: { handoffState: 'HUMAN' } })
            : await this.prisma.conversation.create({ data: { customerId, handoffState: 'HUMAN' } });
        await this.prisma.message.create({
            data: { conversationId: conversation.id, direction: 'INBOUND', body, providerMessageId: `app-${randomUUID()}`, status: 'DELIVERED' },
        });
    }
};
AccountService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(CustomerAuthService)),
    __param(2, Inject(STORAGE)),
    __metadata("design:paramtypes", [PrismaClient,
        CustomerAuthService, Object])
], AccountService);
export { AccountService };
function firstName(name) {
    return name ? (name.split(' ')[0] ?? null) : null;
}
//# sourceMappingURL=account.service.js.map