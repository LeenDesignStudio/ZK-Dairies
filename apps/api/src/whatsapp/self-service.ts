import { t, type Locale, type MessageKey } from '@zk/i18n';
import { businessDateIso, formatPaisa } from '@zk/shared';
import type { WhatsAppOutbound } from '../providers/types.js';
import { earliestChangeDate } from './cutoff.js';
import type { InboundMessage } from './parse-webhook.js';
import type { SlotName } from './register.js';

const OPEN_PAUSE = '2099-12-31';
const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);

export type DeliveryStatusName = 'SCHEDULED' | 'OUT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'MISSED';

export type DeliverySnap = {
  id: string;
  date: string;
  slot: SlotName;
  qty: number;
  status: DeliveryStatusName;
};

export type PauseSnap = { id: string; fromDate: string; toDate: string };

export type Subscriber = {
  customerId: string;
  subscriptionId: string;
  qtyPerDay: number;
  slot: SlotName;
  status: 'ACTIVE' | 'PAUSED';
  zoneId: string;
  zoneSlots: SlotName[];
  deliveries: DeliverySnap[];
  pauses: PauseSnap[];
  invoice: { periodStart: string; periodEnd: string; total: number } | null;
  balance: number;
};

export interface SelfStore {
  changeCutoff(): Promise<string>;
  subscriber(phone: string): Promise<Subscriber | null>;
  saveSubscriber(previous: Subscriber, next: Subscriber, recordChange: boolean): Promise<void>;
  addTicket(input: {
    customerId: string;
    subject: string;
    body: string;
    category: 'COMPLAINT' | 'DELIVERY' | 'BILLING' | 'OTHER';
    priority: 'LOW' | 'NORMAL' | 'HIGH';
  }): Promise<void>;
  setHandoff(customerId: string): Promise<void>;
  handoff(phone: string): Promise<'BOT' | 'HUMAN'>;
}

type Intent =
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'qty' }
  | { kind: 'slot' }
  | { kind: 'missed' }
  | { kind: 'invoice' }
  | { kind: 'support' }
  | { kind: 'menu' }
  | { kind: 'quantity'; qty: number }
  | { kind: 'set-slot'; slot: SlotName }
  | { kind: 'skip' }
  | { kind: 'missed-date'; date: string };

type Reply =
  | { kind: 'text'; key: MessageKey; values?: Record<string, string> }
  | { kind: 'menu' }
  | { kind: 'ask-slot' };

type Decision = {
  subscriber: Subscriber;
  recordChange: boolean;
  ticket: {
    subject: string;
    body: string;
    category: 'COMPLAINT' | 'DELIVERY' | 'BILLING' | 'OTHER';
    priority: 'LOW' | 'NORMAL' | 'HIGH';
  } | null;
  handoff: boolean;
  reply: Reply;
};

function clone(subscriber: Subscriber): Subscriber {
  return {
    ...subscriber,
    zoneSlots: [...subscriber.zoneSlots],
    deliveries: subscriber.deliveries.map((row) => ({ ...row })),
    pauses: subscriber.pauses.map((row) => ({ ...row })),
    invoice: subscriber.invoice ? { ...subscriber.invoice } : null,
    balance: subscriber.balance,
  };
}

function normalize(body: string): string {
  return body.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function intentOf(message: Pick<InboundMessage, 'body' | 'replyId'>): Intent {
  const reply = message.replyId;
  if (
    reply === 'pause' ||
    reply === 'resume' ||
    reply === 'qty' ||
    reply === 'slot' ||
    reply === 'skip' ||
    reply === 'missed' ||
    reply === 'invoice' ||
    reply === 'support'
  ) {
    return { kind: reply };
  }
  if (reply === 'morning') {
    return { kind: 'set-slot', slot: 'MORNING' };
  }
  if (reply === 'evening') {
    return { kind: 'set-slot', slot: 'EVENING' };
  }
  const text = normalize(message.body);
  if (text === 'pause' || text === 'band' || text === 'ruk') {
    return { kind: 'pause' };
  }
  if (text === 'resume' || text === 'chalu' || text === 'shuru') {
    return { kind: 'resume' };
  }
  if (text === 'kal nahi') {
    return { kind: 'skip' };
  }
  if (text === 'doodh nahi aya' || text === 'missed') {
    return { kind: 'missed' };
  }
  if (text === 'invoice' || text === 'bill') {
    return { kind: 'invoice' };
  }
  if (text === 'support' || text === 'agent' || text === 'complaint') {
    return { kind: 'support' };
  }
  if (text === 'morning' || text === 'subah') {
    return { kind: 'set-slot', slot: 'MORNING' };
  }
  if (text === 'evening' || text === 'sham') {
    return { kind: 'set-slot', slot: 'EVENING' };
  }
  if (/^([1-9]|10)$/.test(text)) {
    return { kind: 'quantity', qty: Number(text) };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return { kind: 'missed-date', date: text };
  }
  return { kind: 'menu' };
}

function retarget(subscriber: Subscriber, effective: string, desired: { slot: SlotName; qty: number; status: 'SCHEDULED' | 'SKIPPED' }): void {
  for (const row of subscriber.deliveries) {
    if (row.date < effective || LOCKED.has(row.status)) {
      continue;
    }
    const clash = subscriber.deliveries.some(
      (other) => other !== row && other.date === row.date && other.slot === desired.slot,
    );
    row.qty = desired.qty;
    row.status = desired.status;
    if (!clash) {
      row.slot = desired.slot;
    }
  }
  const sameDay = subscriber.deliveries.filter((row) => row.date === effective);
  if (sameDay.length === 0) {
    subscriber.deliveries.push({
      id: `new-${effective}-${desired.slot}`,
      date: effective,
      slot: desired.slot,
      qty: desired.qty,
      status: desired.status,
    });
  }
}

function openPause(subscriber: Subscriber): PauseSnap | undefined {
  return subscriber.pauses.find((pause) => pause.toDate === OPEN_PAUSE);
}

export function decide(message: Pick<InboundMessage, 'body' | 'replyId'>, subscriber: Subscriber, now: Date, cutoff: string): Decision {
  const next = clone(subscriber);
  const intent = intentOf(message);
  const effective = earliestChangeDate(now, cutoff);
  const base = { subscriber: next, recordChange: false, ticket: null, handoff: false };

  if (intent.kind === 'menu' || intent.kind === 'qty' || intent.kind === 'slot' || intent.kind === 'missed') {
    if (intent.kind === 'slot') {
      return { ...base, reply: { kind: 'ask-slot' } };
    }
    if (intent.kind === 'qty') {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.askQty' } };
    }
    if (intent.kind === 'missed') {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.askDate' } };
    }
    return { ...base, reply: { kind: 'menu' } };
  }

  if (intent.kind === 'pause') {
    if (next.status === 'PAUSED' && openPause(next)) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.paused', values: { date: openPause(next)?.fromDate ?? effective } } };
    }
    next.status = 'PAUSED';
    next.pauses.push({ id: `new-pause-${effective}`, fromDate: effective, toDate: OPEN_PAUSE });
    retarget(next, effective, { slot: next.slot, qty: next.qtyPerDay, status: 'SKIPPED' });
    return { subscriber: next, recordChange: true, ticket: null, handoff: false, reply: { kind: 'text', key: 'whatsapp.menu.paused', values: { date: effective } } };
  }

  if (intent.kind === 'resume') {
    const pause = openPause(next);
    if (next.status === 'ACTIVE' && !pause) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.resumed', values: { date: effective } } };
    }
    next.status = 'ACTIVE';
    if (pause) {
      const end = addDays(effective, -1);
      if (end < pause.fromDate) {
        next.pauses = next.pauses.filter((row) => row.id !== pause.id);
      } else {
        pause.toDate = end;
      }
    }
    retarget(next, effective, { slot: next.slot, qty: next.qtyPerDay, status: 'SCHEDULED' });
    return { subscriber: next, recordChange: true, ticket: null, handoff: false, reply: { kind: 'text', key: 'whatsapp.menu.resumed', values: { date: effective } } };
  }

  if (intent.kind === 'quantity') {
    if (intent.qty === next.qtyPerDay) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.quantity', values: { qty: String(intent.qty), date: effective } } };
    }
    next.qtyPerDay = intent.qty;
    retarget(next, effective, { slot: next.slot, qty: intent.qty, status: next.status === 'PAUSED' ? 'SKIPPED' : 'SCHEDULED' });
    return { subscriber: next, recordChange: true, ticket: null, handoff: false, reply: { kind: 'text', key: 'whatsapp.menu.quantity', values: { qty: String(intent.qty), date: effective } } };
  }

  if (intent.kind === 'set-slot') {
    if (!next.zoneSlots.includes(intent.slot)) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.register.slot' } };
    }
    if (intent.slot === next.slot) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.sameSlot', values: { slot: intent.slot } } };
    }
    next.slot = intent.slot;
    retarget(next, effective, { slot: intent.slot, qty: next.qtyPerDay, status: next.status === 'PAUSED' ? 'SKIPPED' : 'SCHEDULED' });
    return { subscriber: next, recordChange: true, ticket: null, handoff: false, reply: { kind: 'text', key: 'whatsapp.menu.slotSet', values: { slot: intent.slot, date: effective } } };
  }

  if (intent.kind === 'skip') {
    const locked = next.deliveries.some((row) => row.date === effective && LOCKED.has(row.status));
    if (locked) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.locked', values: { date: effective } } };
    }
    const covered = next.pauses.some((pause) => pause.fromDate <= effective && pause.toDate >= effective);
    if (!covered) {
      next.pauses.push({ id: `new-pause-${effective}-day`, fromDate: effective, toDate: effective });
    }
    const sameDay = next.deliveries.filter((row) => row.date === effective);
    if (sameDay.length === 0) {
      next.deliveries.push({
        id: `new-${effective}-${next.slot}`,
        date: effective,
        slot: next.slot,
        qty: next.qtyPerDay,
        status: 'SKIPPED',
      });
    } else {
      for (const row of sameDay) {
        if (!LOCKED.has(row.status)) {
          row.status = 'SKIPPED';
        }
      }
    }
    return { subscriber: next, recordChange: true, ticket: null, handoff: false, reply: { kind: 'text', key: 'whatsapp.menu.skipped', values: { date: effective } } };
  }

  if (intent.kind === 'missed-date') {
    const today = businessDateIso(now);
    if (intent.date > today) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.missedFuture', values: { date: intent.date } } };
    }
    const row = next.deliveries.find((delivery) => delivery.date === intent.date);
    if (!row) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.missedNone', values: { date: intent.date } } };
    }
    if (row.status === 'MISSED') {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.missedAlready', values: { date: intent.date } } };
    }
    row.status = 'MISSED';
    return {
      subscriber: next,
      recordChange: false,
      ticket: { subject: `Missed delivery ${intent.date}`, body: intent.date, category: 'DELIVERY', priority: 'NORMAL' },
      handoff: false,
      reply: { kind: 'text', key: 'whatsapp.menu.missedDone', values: { date: intent.date } },
    };
  }

  if (intent.kind === 'invoice') {
    if (!next.invoice) {
      return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.noInvoice' } };
    }
    return { ...base, reply: { kind: 'text', key: 'whatsapp.menu.invoiceBody' } };
  }

  return {
    ...base,
    handoff: true,
    ticket: { subject: 'Talk to support', body: message.body.trim() || 'Talk to support', category: 'COMPLAINT', priority: 'NORMAL' },
    reply: { kind: 'text', key: 'whatsapp.menu.supportDone' },
  };
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error('Invalid date');
  }
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function fill(locale: Locale, key: MessageKey, values: Record<string, string> | undefined): string {
  let text = t(locale, key);
  for (const [name, value] of Object.entries(values ?? {})) {
    const shown = name === 'slot' ? t(locale, value === 'EVENING' ? 'whatsapp.slot.evening' : 'whatsapp.slot.morning') : value;
    text = text.replaceAll(`{${name}}`, shown);
  }
  return text;
}

function menu(locale: Locale, phone: string): WhatsAppOutbound {
  const rows = [
    ['pause', 'whatsapp.menu.pause'],
    ['resume', 'whatsapp.menu.resume'],
    ['qty', 'whatsapp.menu.qty'],
    ['slot', 'whatsapp.menu.slot'],
    ['skip', 'whatsapp.menu.skip'],
    ['missed', 'whatsapp.menu.missed'],
    ['invoice', 'whatsapp.menu.invoice'],
    ['support', 'whatsapp.menu.support'],
  ] as const;
  return {
    kind: 'list',
    to: phone,
    body: t(locale, 'whatsapp.menu.body'),
    button: t(locale, 'whatsapp.menu.button'),
    sections: [{ title: t(locale, 'whatsapp.menu.section'), rows: rows.map(([id, key]) => ({ id, title: t(locale, key) })) }],
  };
}

function render(reply: Reply, locale: Locale, phone: string, subscriber: Subscriber): WhatsAppOutbound {
  if (reply.kind === 'menu') {
    return menu(locale, phone);
  }
  if (reply.kind === 'ask-slot') {
    return {
      kind: 'buttons',
      to: phone,
      body: t(locale, 'whatsapp.menu.askSlot'),
      buttons: [
        { id: 'morning', title: t(locale, 'whatsapp.menu.morning') },
        { id: 'evening', title: t(locale, 'whatsapp.menu.evening') },
      ],
    };
  }
  if (reply.key === 'whatsapp.menu.invoiceBody' && subscriber.invoice) {
    return {
      kind: 'text',
      to: phone,
      body: fill(locale, reply.key, {
        start: subscriber.invoice.periodStart,
        end: subscriber.invoice.periodEnd,
        amount: formatPaisa(subscriber.invoice.total, locale),
        balance: formatPaisa(subscriber.balance, locale),
      }),
    };
  }
  return { kind: 'text', to: phone, body: fill(locale, reply.key, reply.values) };
}

export async function serveSubscriber(
  message: InboundMessage,
  phone: string,
  locale: Locale,
  deps: { store: SelfStore; send: (input: WhatsAppOutbound) => Promise<unknown>; now: Date },
): Promise<void> {
  const subscriber = await deps.store.subscriber(phone);
  if (!subscriber) {
    return;
  }
  if ((await deps.store.handoff(phone)) === 'HUMAN') {
    return;
  }
  const decision = decide(message, subscriber, deps.now, await deps.store.changeCutoff());
  const changed = JSON.stringify(decision.subscriber) !== JSON.stringify(subscriber);
  if (changed) {
    await deps.store.saveSubscriber(subscriber, decision.subscriber, decision.recordChange);
  }
  if (decision.ticket) {
    await deps.store.addTicket({ customerId: subscriber.customerId, ...decision.ticket });
  }
  if (decision.handoff) {
    await deps.store.setHandoff(subscriber.customerId);
  }
  await deps.send(render(decision.reply, locale, phone, decision.subscriber));
}
