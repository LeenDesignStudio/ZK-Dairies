import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { t, type Locale } from '@zk/i18n';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { parseBody } from '../parse.js';
import type { PushProvider, SmsProvider } from '../providers/types.js';
import { PUSH, SMS } from '../providers/tokens.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import {
  SEND_BATCH,
  QUIET_END,
  QUIET_START,
  inQuietHours,
  parseClock,
  parseSendAt,
  pickChannel,
  referralWhere,
  segmentWhere,
  templateName,
  winBackWhere,
  type CampaignKind,
  type Channel,
  type NotifyEvent,
} from './rules.js';

const eventSchema = z.object({
  customerId: z.string().trim().min(1),
  event: z.enum(['ORDER', 'DELIVERY', 'WALLET', 'PAYMENT', 'LOW_BALANCE', 'REMINDER']),
  detail: z.string().trim().max(80).optional(),
});

const campaignSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['MESSAGE', 'WINBACK', 'REFERRAL']),
  body: z.string().trim().min(1).max(1000),
  segmentId: z.string().trim().min(1).optional(),
  sendAt: z.string().trim().max(40).optional(),
});

type Audience = {
  id: string;
  phone: string;
  language: 'EN' | 'UR';
  whatsappOptIn: boolean;
  notifyPref: { push: boolean; sms: boolean; whatsapp: boolean } | null;
  deviceTokens: { token: string }[];
  referralsMade: { code: string }[];
};

type Stored = {
  id: string;
  customerId: string | null;
  campaignId: string | null;
  channel: string | null;
  event: string | null;
  title: string;
  body: string;
};

const copy: Record<NotifyEvent, { title: 'notify.orderTitle' | 'notify.deliveryTitle' | 'notify.walletTitle' | 'notify.paymentTitle' | 'notify.lowTitle' | 'notify.reminderTitle'; body: 'notify.orderBody' | 'notify.deliveryBody' | 'notify.walletBody' | 'notify.paymentBody' | 'notify.lowBody' | 'notify.reminderBody' }> = {
  ORDER: { title: 'notify.orderTitle', body: 'notify.orderBody' },
  DELIVERY: { title: 'notify.deliveryTitle', body: 'notify.deliveryBody' },
  WALLET: { title: 'notify.walletTitle', body: 'notify.walletBody' },
  PAYMENT: { title: 'notify.paymentTitle', body: 'notify.paymentBody' },
  LOW_BALANCE: { title: 'notify.lowTitle', body: 'notify.lowBody' },
  REMINDER: { title: 'notify.reminderTitle', body: 'notify.reminderBody' },
};

@Injectable()
export class NotifyService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PUSH) private readonly push: PushProvider,
    @Inject(SMS) private readonly sms: SmsProvider,
    @Inject(WhatsAppOutbound) private readonly whatsapp: WhatsAppOutbound,
  ) {}

  async campaigns(): Promise<{ id: string; name: string; kind: string; status: string; sendAt: string | null; segment: string | null; sent: number; failed: number; queued: number }[]> {
    const rows = await this.prisma.campaign.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { segment: true, notifications: { select: { status: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      status: row.status,
      sendAt: row.sendAt ? row.sendAt.toISOString() : null,
      segment: row.segment?.name ?? null,
      sent: row.notifications.filter((note) => note.status === 'SENT').length,
      failed: row.notifications.filter((note) => note.status === 'FAILED').length,
      queued: row.notifications.filter((note) => note.status === 'QUEUED').length,
    }));
  }

  async create(body: unknown, now = new Date()): Promise<{ id: string }> {
    const input = parseBody(campaignSchema, body);
    if (input.kind === 'MESSAGE' && !input.segmentId) {
      throw new BadRequestException('Choose a segment');
    }
    const sendAt = input.sendAt ? parseSendAt(input.sendAt) : null;
    if (input.sendAt && !sendAt) {
      throw new BadRequestException('Enter a send time');
    }
    if (input.kind === 'MESSAGE' && input.segmentId) {
      const segment = await this.prisma.segment.findUnique({ where: { id: input.segmentId } });
      if (!segment) {
        throw new NotFoundException('Not found');
      }
    }
    const future = sendAt !== null && sendAt.getTime() > now.getTime();
    const campaign = await this.prisma.campaign.create({
      data: {
        name: input.name,
        kind: input.kind,
        body: input.body,
        segmentId: input.kind === 'MESSAGE' ? input.segmentId : null,
        sendAt,
        status: future ? 'SCHEDULED' : 'DRAFT',
      },
    });
    if (!future) {
      await this.fanOut(campaign.id, now);
    }
    return { id: campaign.id };
  }

  async run(now = new Date()): Promise<{ sent: number }> {
    const quiet = await this.quiet(now);
    if (quiet) {
      return { sent: 0 };
    }
    const due = await this.prisma.campaign.findMany({
      where: { status: 'SCHEDULED', OR: [{ sendAt: null }, { sendAt: { lte: now } }] },
    });
    for (const campaign of due) {
      const existing = await this.prisma.notification.count({ where: { campaignId: campaign.id } });
      if (existing === 0) {
        await this.fanOut(campaign.id, now);
      }
    }
    const queued = await this.prisma.notification.findMany({ where: { status: 'QUEUED' }, orderBy: { id: 'asc' }, take: SEND_BATCH });
    let sent = 0;
    for (const row of queued) {
      const status = await this.dispatchStored(row, now);
      if (status === 'SENT') {
        sent += 1;
      }
    }
    const waiting = await this.prisma.notification.findMany({
      where: { status: 'QUEUED', campaignId: { not: null } },
      select: { campaignId: true },
    });
    const held = new Set(waiting.map((row) => row.campaignId));
    for (const campaign of due) {
      if (!held.has(campaign.id)) {
        await this.prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'SENT' } });
      }
    }
    return { sent };
  }

  event(body: unknown, now = new Date()): Promise<{ id: string; status: string }> {
    const input = parseBody(eventSchema, body);
    return this.sendEvent({ customerId: input.customerId, event: input.event, detail: input.detail, now });
  }

  async sendEvent(input: { customerId: string; event: NotifyEvent; detail?: string; now?: Date }): Promise<{ id: string; status: string }> {
    const now = input.now ?? new Date();
    const customer = await this.loadOne(input.customerId);
    if (!customer) {
      return { id: '', status: 'FAILED' };
    }
    const locale = customer.language === 'UR' ? 'ur' : 'en';
    const text = copy[input.event];
    const detail = input.detail?.trim() ?? '';
    const body = detail.length > 0 ? `${t(locale, text.body)} ${detail}` : t(locale, text.body);
    const saved = await this.deliver({
      customer,
      event: input.event,
      title: t(locale, text.title),
      body,
      campaignId: null,
      now,
    });
    return saved;
  }

  private async fanOut(campaignId: string, now: Date): Promise<void> {
    const campaign = await this.prisma.campaign.findUnique({ where: { id: campaignId }, include: { segment: true } });
    if (!campaign) {
      return;
    }
    const kind = campaignKind(campaign.kind);
    const where = kind === 'WINBACK' ? winBackWhere() : kind === 'REFERRAL' ? referralWhere() : segmentWhere(campaign.segment?.rule);
    let cursor: string | undefined;
    for (;;) {
      const customers = await this.prisma.customer.findMany({
        where,
        orderBy: { id: 'asc' },
        take: SEND_BATCH,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          notifyPref: true,
          deviceTokens: { select: { token: true } },
          referralsMade: { where: { refereeId: null }, select: { code: true }, take: 1 },
        },
      });
      if (customers.length === 0) {
        break;
      }
      for (const customer of customers) {
        const code = customer.referralsMade[0]?.code;
        const body = kind === 'REFERRAL' && code ? `${campaign.body} ${code}` : campaign.body;
        await this.deliver({ customer, event: 'CAMPAIGN', title: campaign.name, body, campaignId: campaign.id, now });
      }
      const last = customers[customers.length - 1];
      if (!last || customers.length < SEND_BATCH) {
        break;
      }
      cursor = last.id;
    }
    const quiet = await this.quiet(now);
    const waiting = await this.prisma.notification.count({ where: { campaignId: campaign.id, status: 'QUEUED' } });
    await this.prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: quiet || waiting > 0 ? 'SCHEDULED' : 'SENT' },
    });
  }

  private async deliver(input: {
    customer: Audience;
    event: NotifyEvent | 'CAMPAIGN';
    title: string;
    body: string;
    campaignId: string | null;
    now: Date;
  }): Promise<{ id: string; status: string }> {
    const channel = pickChannel({
      push: input.customer.notifyPref?.push ?? true,
      sms: input.customer.notifyPref?.sms ?? true,
      whatsapp: input.customer.notifyPref?.whatsapp ?? true,
      whatsappOptIn: input.customer.whatsappOptIn,
      hasPushToken: input.customer.deviceTokens.length > 0,
    });
    const quiet = channel !== null && (await this.quiet(input.now));
    const status = channel === null ? 'FAILED' : quiet ? 'QUEUED' : await this.send(input.customer, channel, input.event, input.title, input.body, input.now);
    const saved = await this.prisma.notification.create({
      data: {
        customerId: input.customer.id,
        campaignId: input.campaignId,
        channel,
        event: input.event,
        title: input.title,
        body: input.body,
        status,
      },
    });
    return { id: saved.id, status };
  }

  private async dispatchStored(row: Stored, now: Date): Promise<string> {
    if (!row.customerId || !isChannel(row.channel)) {
      await this.prisma.notification.update({ where: { id: row.id }, data: { status: 'FAILED' } });
      return 'FAILED';
    }
    const customer = await this.loadOne(row.customerId);
    const allowed = customer ? pickChannel(prefOf(customer)) : null;
    if (!customer || allowed !== row.channel) {
      await this.prisma.notification.update({ where: { id: row.id }, data: { status: 'FAILED' } });
      return 'FAILED';
    }
    const event = isEvent(row.event) ? row.event : 'CAMPAIGN';
    const status = await this.send(customer, row.channel, event, row.title, row.body, now);
    await this.prisma.notification.update({ where: { id: row.id }, data: { status } });
    return status;
  }

  private async send(customer: Audience, channel: Channel, event: NotifyEvent | 'CAMPAIGN', title: string, body: string, now: Date): Promise<'SENT' | 'FAILED'> {
    try {
      if (channel === 'PUSH') {
        let delivered = false;
        for (const device of customer.deviceTokens) {
          await this.push.send({ token: device.token, title, body });
          delivered = true;
        }
        return delivered ? 'SENT' : 'FAILED';
      }
      if (channel === 'SMS') {
        await this.sms.send({ to: customer.phone, body });
        return 'SENT';
      }
      const locale: Locale = customer.language === 'UR' ? 'ur' : 'en';
      await this.whatsapp.send({ kind: 'template', to: customer.phone, name: templateName(event), language: locale, variables: [body] }, now);
      return 'SENT';
    } catch (error) {
      console.error(`Notify ${channel}: ${error instanceof Error ? error.message : 'failed'}`);
      return 'FAILED';
    }
  }

  private async quiet(now: Date): Promise<boolean> {
    const start = await this.clock('notify.quietStart', QUIET_START);
    const end = await this.clock('notify.quietEnd', QUIET_END);
    return inQuietHours(now, start, end);
  }

  private async clock(key: string, fallback: string): Promise<string> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return typeof row?.value === 'string' && parseClock(row.value) !== null ? row.value : fallback;
  }

  private loadOne(id: string): Promise<Audience | null> {
    return this.prisma.customer.findUnique({
      where: { id },
      include: {
        notifyPref: true,
        deviceTokens: { select: { token: true } },
        referralsMade: { where: { refereeId: null }, select: { code: true }, take: 1 },
      },
    });
  }
}

function prefOf(customer: Audience): { push: boolean; sms: boolean; whatsapp: boolean; whatsappOptIn: boolean; hasPushToken: boolean } {
  return {
    push: customer.notifyPref?.push ?? true,
    sms: customer.notifyPref?.sms ?? true,
    whatsapp: customer.notifyPref?.whatsapp ?? true,
    whatsappOptIn: customer.whatsappOptIn,
    hasPushToken: customer.deviceTokens.length > 0,
  };
}

function campaignKind(value: string): CampaignKind {
  if (value === 'WINBACK' || value === 'REFERRAL') {
    return value;
  }
  return 'MESSAGE';
}

function isChannel(value: string | null): value is Channel {
  return value === 'PUSH' || value === 'SMS' || value === 'WHATSAPP';
}

function isEvent(value: string | null): value is NotifyEvent | 'CAMPAIGN' {
  return value === 'ORDER' || value === 'DELIVERY' || value === 'WALLET' || value === 'PAYMENT' || value === 'LOW_BALANCE' || value === 'REMINDER' || value === 'CAMPAIGN';
}
