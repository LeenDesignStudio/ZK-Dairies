import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { t, type Locale, type MessageKey } from '@zk/i18n';
import { Prisma, PrismaClient } from '@zk/db';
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
  limitTo,
  parseClock,
  parseSendAt,
  pickChannel,
  prefFor,
  referralWhere,
  templateName,
  templateValues,
  winBackWhere,
  type CampaignKind,
  type Channel,
  type ChannelPref,
  type NotifyEvent,
} from './rules.js';
import { segmentFilter } from './segments.js';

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
  channels: z.array(z.enum(['PUSH', 'SMS', 'WHATSAPP'])).max(3).optional(),
  templateName: z.string().trim().min(1).max(80).optional(),
  draft: z.boolean().optional(),
});

const reachSchema = z.object({
  kind: z.enum(['MESSAGE', 'WINBACK', 'REFERRAL']),
  segmentId: z.string().trim().min(1).optional(),
  channels: z.array(z.enum(['PUSH', 'SMS', 'WHATSAPP'])).max(3).optional(),
});

const RESULT_DAYS = 7;

export type Reach = { push: number; sms: number; whatsapp: number; none: number; total: number };
export type CampaignRow = {
  id: string;
  name: string;
  kind: string;
  status: string;
  sendAt: string | null;
  segment: string | null;
  segmentId: string | null;
  body: string;
  channels: string[];
  templateName: string | null;
  sent: number;
  failed: number;
  queued: number;
  read: number;
  readable: number;
  /** What recipients did in the week after: topped up, resumed, or brought a friend. */
  result: number;
};

type Audience = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  whatsappOptIn: boolean;
  notifyPref: { push: boolean; sms: boolean; whatsapp: boolean; topics: unknown } | null;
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

const copy: Record<NotifyEvent, { title: MessageKey; body: MessageKey }> = {
  ORDER: { title: 'notify.orderTitle', body: 'notify.orderBody' },
  DELIVERY: { title: 'notify.deliveryTitle', body: 'notify.deliveryBody' },
  WALLET: { title: 'notify.walletTitle', body: 'notify.walletBody' },
  PAYMENT: { title: 'notify.paymentTitle', body: 'notify.paymentBody' },
  LOW_BALANCE: { title: 'notify.lowTitle', body: 'notify.lowBody' },
  REMINDER: { title: 'notify.reminderTitle', body: 'notify.reminderBody' },
  DELAY: { title: 'notify.delayTitle', body: 'notify.delayBody' },
};

@Injectable()
export class NotifyService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PUSH) private readonly push: PushProvider,
    @Inject(SMS) private readonly sms: SmsProvider,
    @Inject(WhatsAppOutbound) private readonly whatsapp: WhatsAppOutbound,
  ) {}

  async campaigns(): Promise<CampaignRow[]> {
    const rows = await this.prisma.campaign.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { segment: true, notifications: { select: { status: true, channel: true, readAt: true, customerId: true } } },
    });
    return Promise.all(
      rows.map(async (row) => {
        const sent = row.notifications.filter((note) => note.status === 'SENT');
        const readable = sent.filter((note) => note.channel === 'PUSH');
        return {
          id: row.id,
          name: row.name,
          kind: row.kind,
          status: row.status,
          sendAt: row.sendAt ? row.sendAt.toISOString() : null,
          segment: row.segment?.name ?? null,
          segmentId: row.segmentId,
          body: row.body,
          channels: row.channels,
          templateName: row.templateName,
          sent: sent.length,
          failed: row.notifications.filter((note) => note.status === 'FAILED').length,
          queued: row.notifications.filter((note) => note.status === 'QUEUED').length,
          read: readable.filter((note) => note.readAt !== null).length,
          readable: readable.length,
          result: await this.outcome(row.kind, row.sendAt ?? row.createdAt, sent.flatMap((note) => (note.customerId ? [note.customerId] : []))),
        };
      }),
    );
  }

  /** Approved WhatsApp templates, one line per name with the languages it is approved in. */
  async templates(): Promise<{ name: string; languages: string[]; body: string | null }[]> {
    const rows = await this.prisma.messageTemplate.findMany({ where: { approved: true }, orderBy: [{ name: 'asc' }, { language: 'asc' }] });
    const byName = new Map<string, { name: string; languages: string[]; body: string | null }>();
    for (const row of rows) {
      const line = byName.get(row.name) ?? { name: row.name, languages: [], body: row.body };
      line.languages.push(row.language);
      byName.set(row.name, line);
    }
    return [...byName.values()];
  }

  /** How many people each channel would reach. Nothing is sent. */
  async reach(query: unknown): Promise<Reach> {
    const input = parseBody(reachSchema, query);
    const where = await this.audience(input.kind, input.segmentId);
    const customers = await this.prisma.customer.findMany({
      where,
      select: { whatsappOptIn: true, notifyPref: true, _count: { select: { deviceTokens: true } } },
    });
    const reach: Reach = { push: 0, sms: 0, whatsapp: 0, none: 0, total: customers.length };
    for (const customer of customers) {
      const pref = prefFor(
        prefOf({ ...customer, deviceTokens: customer._count.deviceTokens > 0 ? [{ token: '' }] : [] }),
        customer.notifyPref?.topics,
        'CAMPAIGN',
      );
      const channel = pickChannel(limitTo(pref, input.channels ?? []));
      reach[channel === 'PUSH' ? 'push' : channel === 'SMS' ? 'sms' : channel === 'WHATSAPP' ? 'whatsapp' : 'none'] += 1;
    }
    return reach;
  }

  async create(body: unknown, now = new Date()): Promise<{ id: string }> {
    const { data, future } = await this.campaignData(body, now);
    const campaign = await this.prisma.campaign.create({ data });
    if (data.status === 'DRAFT' && !future && !isDraft(body)) {
      await this.fanOut(campaign.id, now);
    }
    return { id: campaign.id };
  }

  /** Change a campaign that has not gone out. Saving it without the draft flag schedules or sends it. */
  async update(id: string, body: unknown, now = new Date()): Promise<{ id: string }> {
    const campaign = await this.prisma.campaign.findUnique({ where: { id }, include: { _count: { select: { notifications: true } } } });
    if (!campaign) {
      throw new NotFoundException('Not found');
    }
    if (campaign.status === 'SENT' || campaign._count.notifications > 0) {
      throw new BadRequestException('This campaign has already gone out');
    }
    const { data, future } = await this.campaignData(body, now);
    await this.prisma.campaign.update({ where: { id }, data });
    if (data.status === 'DRAFT' && !future && !isDraft(body)) {
      await this.fanOut(id, now);
    }
    return { id };
  }

  private async campaignData(body: unknown, now: Date): Promise<{ data: Prisma.CampaignUncheckedCreateInput; future: boolean }> {
    const input = parseBody(campaignSchema, body);
    const draft = input.draft === true;
    if (input.kind === 'MESSAGE' && !input.segmentId && !draft) {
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
    if (input.templateName) {
      const approved = await this.prisma.messageTemplate.count({ where: { name: input.templateName, approved: true } });
      if (approved === 0) {
        throw new BadRequestException('Template is not approved');
      }
    }
    const future = sendAt !== null && sendAt.getTime() > now.getTime();
    return {
      future,
      data: {
        name: input.name,
        kind: input.kind,
        body: input.body,
        segmentId: input.kind === 'MESSAGE' ? (input.segmentId ?? null) : null,
        sendAt,
        status: future && !draft ? 'SCHEDULED' : 'DRAFT',
        ...(input.channels ? { channels: input.channels } : {}),
        ...(input.templateName ? { templateName: input.templateName } : {}),
      },
    };
  }

  private async audience(kind: CampaignKind, segmentId: string | undefined | null): Promise<Prisma.CustomerWhereInput> {
    if (kind === 'WINBACK') {
      return winBackWhere();
    }
    if (kind === 'REFERRAL') {
      return referralWhere();
    }
    const segment = segmentId ? await this.prisma.segment.findUnique({ where: { id: segmentId } }) : null;
    return segmentFilter(this.prisma, segment?.rule);
  }

  private async outcome(kind: string, from: Date, customerIds: string[]): Promise<number> {
    if (customerIds.length === 0) {
      return 0;
    }
    const window = { gte: from, lte: new Date(from.getTime() + RESULT_DAYS * 24 * 60 * 60 * 1000) };
    if (kind === 'REFERRAL') {
      return this.prisma.referral.count({ where: { referrerId: { in: customerIds }, referee: { is: { createdAt: window } } } });
    }
    if (kind === 'WINBACK') {
      const rows = await this.prisma.subscriptionChange.findMany({
        where: { status: 'ACTIVE', createdAt: window, subscription: { customerId: { in: customerIds } } },
        select: { subscription: { select: { customerId: true } } },
      });
      return new Set(rows.map((row) => row.subscription.customerId)).size;
    }
    return this.prisma.wallet.count({
      where: { customerId: { in: customerIds }, topUps: { some: { status: 'CONFIRMED', createdAt: window } } },
    });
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

  /** `chat` is a fuller WhatsApp message for the same event. It is tried before SMS and answers whether it went out. */
  async sendEvent(input: { customerId: string; event: NotifyEvent; detail?: string; now?: Date; chat?: () => Promise<boolean> }): Promise<{ id: string; status: string }> {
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
      chat: input.chat,
    });
    return saved;
  }

  private async fanOut(campaignId: string, now: Date): Promise<void> {
    const campaign = await this.prisma.campaign.findUnique({ where: { id: campaignId }, include: { segment: true } });
    if (!campaign) {
      return;
    }
    const kind = campaignKind(campaign.kind);
    const where = kind === 'MESSAGE' ? await segmentFilter(this.prisma, campaign.segment?.rule, now) : await this.audience(kind, null);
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
        await this.deliver({ customer, event: 'CAMPAIGN', title: campaign.name, body, campaignId: campaign.id, now, channels: campaign.channels, templateName: campaign.templateName });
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
    channels?: readonly string[];
    templateName?: string | null;
    chat?: () => Promise<boolean>;
  }): Promise<{ id: string; status: string }> {
    const picked = pickChannel(limitTo(prefFor(prefOf(input.customer), input.customer.notifyPref?.topics, input.event), input.channels ?? []));
    const quiet = picked !== null && (await this.quiet(input.now));
    const chatted = picked !== 'PUSH' && !quiet && input.chat !== undefined && (await input.chat());
    const channel = chatted ? 'WHATSAPP' : picked;
    const status = chatted ? 'SENT' : channel === null ? 'FAILED' : quiet ? 'QUEUED' : await this.send(input.customer, channel, input.event, input.title, input.body, input.now, input.templateName);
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
    const event = isEvent(row.event) ? row.event : 'CAMPAIGN';
    const campaign = row.campaignId ? await this.prisma.campaign.findUnique({ where: { id: row.campaignId }, select: { channels: true, templateName: true } }) : null;
    const allowed = customer ? pickChannel(limitTo(prefFor(prefOf(customer), customer.notifyPref?.topics, event), campaign?.channels ?? [])) : null;
    if (!customer || allowed !== row.channel) {
      await this.prisma.notification.update({ where: { id: row.id }, data: { status: 'FAILED' } });
      return 'FAILED';
    }
    const status = await this.send(customer, row.channel, event, row.title, row.body, now, campaign?.templateName);
    await this.prisma.notification.update({ where: { id: row.id }, data: { status } });
    return status;
  }

  private async send(customer: Audience, channel: Channel, event: NotifyEvent | 'CAMPAIGN', title: string, body: string, now: Date, template?: string | null): Promise<'SENT' | 'FAILED'> {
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
      const name = template ?? templateName(event);
      const stored = template ? await this.prisma.messageTemplate.findFirst({ where: { name: template, language: customer.language } }) : null;
      const variables = stored ? templateValues(stored.variables, customer.name.split(' ')[0] ?? customer.name, body) : [body];
      await this.whatsapp.send({ kind: 'template', to: customer.phone, name, language: locale, variables }, now);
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

function prefOf(customer: Pick<Audience, 'notifyPref' | 'whatsappOptIn' | 'deviceTokens'>): ChannelPref {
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
  return value === 'ORDER' || value === 'DELIVERY' || value === 'WALLET' || value === 'PAYMENT' || value === 'LOW_BALANCE' || value === 'REMINDER' || value === 'DELAY' || value === 'CAMPAIGN';
}

function isDraft(body: unknown): boolean {
  return typeof body === 'object' && body !== null && 'draft' in body && body.draft === true;
}
