import { Prisma } from '@zk/db';

export const QUIET_START = '21:00';
export const QUIET_END = '08:00';
export const SEND_BATCH = 100;

export type Channel = 'PUSH' | 'SMS' | 'WHATSAPP';

export type NotifyEvent = 'ORDER' | 'DELIVERY' | 'WALLET' | 'PAYMENT' | 'LOW_BALANCE' | 'REMINDER' | 'DELAY';

/** The rows on the customer's notification settings screen. */
export const TOPICS = ['DELIVERY', 'WALLET', 'LOW_BALANCE', 'BILLS', 'OFFERS'] as const;
export type Topic = (typeof TOPICS)[number];
export type TopicSwitches = Partial<Record<Topic, Partial<Record<'push' | 'sms' | 'whatsapp', boolean>>>>;

export type CampaignKind = 'MESSAGE' | 'WINBACK' | 'REFERRAL';

export type ChannelPref = {
  push: boolean;
  sms: boolean;
  whatsapp: boolean;
  whatsappOptIn: boolean;
  hasPushToken: boolean;
};

export function karachiMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) {
    return 0;
  }
  return hour * 60 + minute;
}

export function parseClock(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) {
    return null;
  }
  return hour * 60 + minute;
}

/** Quiet from `start` inclusive until `end` exclusive. An overnight window crosses midnight. */
export function inQuietHours(now: Date, start: string, end: string): boolean {
  const from = parseClock(start);
  const to = parseClock(end);
  if (from === null || to === null || from === to) {
    return false;
  }
  const minutes = karachiMinutes(now);
  if (from < to) {
    return minutes >= from && minutes < to;
  }
  return minutes >= from || minutes < to;
}

const TOPIC_OF: Record<NotifyEvent | 'CAMPAIGN', Topic> = {
  ORDER: 'DELIVERY',
  DELIVERY: 'DELIVERY',
  WALLET: 'WALLET',
  PAYMENT: 'WALLET',
  LOW_BALANCE: 'LOW_BALANCE',
  REMINDER: 'BILLS',
  DELAY: 'DELIVERY',
  CAMPAIGN: 'OFFERS',
};

/** Read stored switches. Anything that is not an explicit off stays on. */
export function readTopics(value: unknown): TopicSwitches {
  if (typeof value !== 'object' || value === null) {
    return {};
  }
  const source = value as Record<string, unknown>;
  const result: TopicSwitches = {};
  for (const topic of TOPICS) {
    const row = source[topic];
    if (typeof row !== 'object' || row === null) {
      continue;
    }
    const flags = row as Record<string, unknown>;
    result[topic] = { push: flags.push !== false, sms: flags.sms !== false, whatsapp: flags.whatsapp !== false };
  }
  return result;
}

/** Narrow the overall channel switches to one event. */
export function prefFor(pref: ChannelPref, topics: unknown, event: NotifyEvent | 'CAMPAIGN'): ChannelPref {
  const row = readTopics(topics)[TOPIC_OF[event]];
  return {
    ...pref,
    push: pref.push && row?.push !== false,
    sms: pref.sms && row?.sms !== false,
    whatsapp: pref.whatsapp && row?.whatsapp !== false,
  };
}

/** Keep only the channels a campaign was set up for. An empty list allows all of them. */
export function limitTo(pref: ChannelPref, channels: readonly string[]): ChannelPref {
  if (channels.length === 0) {
    return pref;
  }
  return {
    ...pref,
    push: pref.push && channels.includes('PUSH'),
    sms: pref.sms && channels.includes('SMS'),
    whatsapp: pref.whatsapp && channels.includes('WHATSAPP'),
  };
}

/** Fill a template's slots. The first name goes in a name slot and the message goes in the others. */
export function templateValues(variables: unknown, name: string, body: string): string[] {
  if (!Array.isArray(variables)) {
    return [body];
  }
  return variables.map((slot: unknown) => (typeof slot === 'string' && slot.toLowerCase().includes('name') ? name : body));
}

/** One channel: push when a device is registered, otherwise SMS, otherwise an opted-in WhatsApp template. */
export function pickChannel(pref: ChannelPref): Channel | null {
  if (pref.push && pref.hasPushToken) {
    return 'PUSH';
  }
  if (pref.sms) {
    return 'SMS';
  }
  if (pref.whatsapp && pref.whatsappOptIn) {
    return 'WHATSAPP';
  }
  return null;
}

export function templateName(event: NotifyEvent | 'CAMPAIGN'): string {
  switch (event) {
    case 'ORDER':
      return 'order_update';
    case 'DELIVERY':
    case 'DELAY':
      return 'delivery_update';
    case 'WALLET':
      return 'wallet_alert';
    case 'PAYMENT':
      return 'payment_alert';
    case 'LOW_BALANCE':
      return 'wallet_low_balance';
    case 'REMINDER':
      return 'reminder';
    case 'CAMPAIGN':
      return 'campaign_message';
  }
}

export function parseSendAt(value: string): Date | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const zoned = /[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed) ? trimmed : `${trimmed}:00+05:00`;
  const parsed = new Date(zoned);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function segmentWhere(rule: unknown): Prisma.CustomerWhereInput {
  if (typeof rule !== 'object' || rule === null) {
    return { id: { in: [] } };
  }
  const row = rule as { status?: unknown; language?: unknown };
  const where: Prisma.CustomerWhereInput = {};
  if (row.status === 'INACTIVE') {
    where.status = 'INACTIVE';
  } else if (row.status === 'ACTIVE') {
    where.status = 'ACTIVE';
    where.subscriptions = { some: { status: 'ACTIVE' } };
  } else if (row.status === 'PAUSED') {
    where.subscriptions = { some: { status: 'PAUSED' } };
  }
  if (row.language === 'EN' || row.language === 'UR') {
    where.language = row.language;
  }
  if (Object.keys(where).length === 0) {
    return { id: { in: [] } };
  }
  return where;
}

export function winBackWhere(): Prisma.CustomerWhereInput {
  return { OR: [{ status: 'INACTIVE' }, { subscriptions: { some: { status: 'PAUSED' } } }] };
}

export function referralWhere(): Prisma.CustomerWhereInput {
  return { status: 'ACTIVE', subscriptions: { some: { status: 'ACTIVE' } } };
}
