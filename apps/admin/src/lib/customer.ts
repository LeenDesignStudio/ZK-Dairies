import type { MessageKey } from '@zk/i18n';
import type { BadgeTone } from '@/components/kit';
import { methodName } from '@/lib/ledger';
import type { Words } from '@/lib/page';

export type TimelineEvent = {
  at: string;
  kind: 'DELIVERED' | 'FAILED' | 'TOPUP' | 'REFERRAL' | 'TICKET' | 'ORDER' | 'PAUSED' | 'RESUMED' | 'JOINED';
  amount: number | null;
  qty: number | null;
  unit: string | null;
  method: string | null;
  promo: string | null;
  text: string | null;
  proof: string | null;
  stars: number | null;
  number: number | null;
  status: string | null;
  source: string | null;
};

export type Customer360 = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  zone: string | null;
  since: string;
  wallet: { id: string; balance: number } | null;
  spend: number;
  delivered: number;
  missed: number;
  rating: number | null;
  app: { active: boolean; lastOpen: string | null };
  conversationId: string | null;
  plans: { id: string; product: string; unit: string; qty: number; slot: string; status: string; pausedUntil: string | null; label: string; place: string; zone: string }[];
  addresses: { id: string; label: string; text: string; instructions: string; lat: number; lng: number; zone: string }[];
  whatsappOptIn: boolean;
  /** The first day that can still be changed. */
  pausable: string;
  timeline: TimelineEvent[];
};

const GOOD = new Set(['ACTIVE', 'DELIVERED', 'PAID', 'CONFIRMED', 'RESOLVED', 'CLOSED', 'FULFILLED']);
const BAD = new Set(['FAILED', 'MISSED', 'REJECTED']);
const OPEN = new Set(['PAUSED', 'PENDING', 'ISSUED', 'OPEN', 'IN_PROGRESS', 'WAITING', 'OUT']);

export function statusTone(status: string): BadgeTone {
  return GOOD.has(status) ? 'success' : BAD.has(status) ? 'danger' : OPEN.has(status) ? 'warning' : 'neutral';
}

export function statusName(status: string, { w }: Words): string {
  return w(`ops.cust.st.${status}` as MessageKey);
}

const FAILS = ['nobody_home', 'refused', 'wrong_address', 'short_stock', 'unsafe', 'gate_closed'] as const;

/** Why a rider could not deliver. */
export function failReason(reason: string | null, { w }: Words): string {
  const known = FAILS.find((item) => item === reason);
  return w(known ? `run.reason.${known}` : 'run.reason.other');
}

export function invoiceName(number: number): string {
  return `INV-${String(number).padStart(4, '0')}`;
}

/** "1L · photo proof · rated 5", "PKR 3,000 · JazzCash". */
export function eventDetail(event: TimelineEvent, words: Words): string {
  const { w, money } = words;
  const amount = event.amount === null ? '' : event.kind === 'FAILED' ? w('ops.cust.d.credited', { amount: money(event.amount) }) : money(event.amount);
  const text = event.text ? (event.kind === 'REFERRAL' ? w('ops.cust.d.joined', { name: event.text }) : event.kind === 'FAILED' ? failReason(event.text, words) : event.text) : '';
  return [
    event.number === null ? '' : `${event.kind === 'TICKET' ? 'T' : 'O'}-${event.number}`,
    event.qty === null ? '' : `${event.qty} × ${event.unit ?? ''}`.replace(/ × $/, ''),
    event.kind === 'FAILED' ? text : amount,
    event.kind === 'FAILED' ? amount : text,
    event.method ? methodName(event.method, words) : '',
    event.promo ? w('ops.cust.d.promo', { code: event.promo }) : '',
    event.proof ? w(`ops.cust.d.proof.${event.proof}` as MessageKey) : '',
    event.stars === null ? '' : w('ops.cust.d.rated', { stars: event.stars }),
    event.status ? statusName(event.status, words) : '',
    event.source ? w(`ops.cust.source.${event.source}` as MessageKey) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const isTrouble = (event: TimelineEvent) => event.kind === 'FAILED' || event.kind === 'TICKET' || event.kind === 'PAUSED';
