import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaClient, type Prisma } from '@zk/db';
import { z } from 'zod';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { TOPICS, readTopics, type TopicSwitches } from '../notify/rules.js';
import { parseBody } from '../parse.js';
import { STORAGE } from '../providers/tokens.js';
import type { StorageProvider } from '../providers/types.js';
import { slaDueAt } from '../support/handoff.js';

const PHOTO_BYTES = 2_000_000;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const OPEN_TICKETS = ['OPEN', 'IN_PROGRESS', 'WAITING'] as const;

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
const deviceSchema = z.object({
  token: z.string().trim().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, 'not an Expo push token'),
  platform: z.enum(['ios', 'android']),
  deviceId: z.string().trim().max(120).optional(),
});
const forgetSchema = z.object({ token: z.string().trim().min(1).max(200) });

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

type TicketLine = { id: string; number: number; subject: string; status: string; category: string; at: string; updatedAt: string; lastBy: string | null };

@Injectable()
export class AccountService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(CustomerAuthService) private readonly customers: CustomerAuthService,
    @Inject(STORAGE) private readonly storage: StorageProvider,
  ) {}

  async profile(header: string | undefined): Promise<{ name: string; phone: string; email: string; language: string; photoUrl: string | null }> {
    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: await this.customers.customerId(header) } });
    return {
      name: customer.name,
      phone: customer.phone,
      email: customer.contactEmail ?? '',
      language: customer.language,
      photoUrl: customer.photoKey ? await this.storage.signedUrl(customer.photoKey) : null,
    };
  }

  async update(header: string | undefined, body: unknown): Promise<{ language: 'EN' | 'UR' }> {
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

  async photo(header: string | undefined, body: unknown): Promise<{ photoUrl: string }> {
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

  async notifications(header: string | undefined): Promise<{ id: string; event: string; title: string; body: string; at: string; read: boolean }[]> {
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

  /** Remember this phone for push. A token moves to whoever signed in on that phone last. */
  async registerDevice(header: string | undefined, body: unknown): Promise<{ saved: true }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(deviceSchema, body);
    await this.prisma.deviceToken.upsert({
      where: { token: input.token },
      create: { customerId, token: input.token, platform: input.platform, deviceId: input.deviceId ?? null },
      update: { customerId, riderId: null, platform: input.platform, deviceId: input.deviceId ?? null },
    });
    return { saved: true };
  }

  /** Stop pushing to this phone, on sign-out. */
  async forgetDevice(header: string | undefined, body: unknown): Promise<{ removed: number }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(forgetSchema, body);
    const done = await this.prisma.deviceToken.deleteMany({ where: { customerId, token: input.token } });
    return { removed: done.count };
  }

  async markRead(header: string | undefined, body: unknown): Promise<{ read: number }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(readSchema, body ?? {});
    const done = await this.prisma.notification.updateMany({
      where: { customerId, readAt: null, ...(input.id ? { id: input.id } : {}) },
      data: { readAt: new Date() },
    });
    return { read: done.count };
  }

  async topics(header: string | undefined): Promise<Required<TopicSwitches>> {
    const row = await this.prisma.notifyPref.findUnique({ where: { customerId: await this.customers.customerId(header) } });
    const saved = readTopics(row?.topics);
    const on = { push: row?.push ?? true, sms: row?.sms ?? true, whatsapp: row?.whatsapp ?? true };
    return Object.fromEntries(
      TOPICS.map((topic) => [
        topic,
        {
          push: on.push && saved[topic]?.push !== false,
          sms: on.sms && saved[topic]?.sms !== false,
          whatsapp: on.whatsapp && saved[topic]?.whatsapp !== false,
        },
      ]),
    ) as Required<TopicSwitches>;
  }

  /** Saving any row moves the customer to per-topic switches, so an old overall "off" becomes an "off" on each topic. */
  async setTopic(header: string | undefined, body: unknown): Promise<Required<TopicSwitches>> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(topicSchema, body);
    const topics = { ...(await this.topics(header)), [input.topic]: input.channels };
    const data = { topics: topics as Prisma.InputJsonValue, push: true, sms: true, whatsapp: true };
    await this.prisma.notifyPref.upsert({ where: { customerId }, create: { customerId, ...data }, update: data });
    return topics;
  }

  /** An address outside the zones. Staff see it under leads. */
  async lead(header: string | undefined, body: unknown): Promise<{ saved: true }> {
    const input = parseBody(leadSchema, body);
    let phone: string;
    let name = input.name;
    let customerId: string | null = null;
    if (input.signUpToken) {
      phone = await this.customers.signUpPhone(input.signUpToken);
    } else {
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

  async tickets(header: string | undefined): Promise<TicketLine[]> {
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

  async ticket(header: string | undefined, id: string): Promise<TicketLine & { messages: { id: string; mine: boolean; author: string | null; body: string; at: string }[] }> {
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

  async openTicket(header: string | undefined, body: unknown): Promise<{ id: string; number: number }> {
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

  async replyTicket(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(replySchema, body);
    const ticket = await this.prisma.ticket.findFirst({ where: { id, customerId } });
    if (!ticket) {
      throw new NotFoundException('Not found');
    }
    if (!(OPEN_TICKETS as readonly string[]).includes(ticket.status)) {
      throw new BadRequestException('This request is closed. Open a new one.');
    }
    const message = await this.prisma.ticketMessage.create({ data: { ticketId: id, body: input.body, internal: false } });
    await this.prisma.ticket.update({ where: { id }, data: { status: ticket.status === 'WAITING' ? 'OPEN' : ticket.status } });
    await this.mirror(customerId, input.body);
    return { id: message.id };
  }

  /** Staff work from one inbox, so an app message also lands in the customer's conversation. */
  private async mirror(customerId: string, body: string): Promise<void> {
    const existing = await this.prisma.conversation.findFirst({ where: { customerId }, select: { id: true } });
    const conversation = existing
      ? await this.prisma.conversation.update({ where: { id: existing.id }, data: { handoffState: 'HUMAN' } })
      : await this.prisma.conversation.create({ data: { customerId, handoffState: 'HUMAN' } });
    await this.prisma.message.create({
      data: { conversationId: conversation.id, direction: 'INBOUND', body, providerMessageId: `app-${randomUUID()}`, status: 'DELIVERED' },
    });
  }
}

function firstName(name: string | undefined): string | null {
  return name ? (name.split(' ')[0] ?? null) : null;
}
