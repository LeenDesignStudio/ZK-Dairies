import { t, type Locale, type MessageKey } from '@zk/i18n';
import { BUSINESS_TIME_ZONE } from '@zk/shared';
import { shiftIso, todayIso } from './days';

/** A phrase with its {blanks} filled in. */
export function say(locale: Locale, key: MessageKey, blanks: Record<string, string | number> = {}): string {
  return Object.entries(blanks).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(locale, key));
}

function tag(locale: Locale): string {
  return locale === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB';
}

/** A business date such as "Sat 12 Dec". The date has no time, so it is read as UTC. */
export function dayText(locale: Locale, iso: string, year = false): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(',', '');
}

export function shortDay(locale: Locale, iso: string): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00Z`));
}

export function monthText(locale: Locale, month: string): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${month}-01T00:00:00Z`));
}

export function weekdayText(locale: Locale, iso: string, style: 'short' | 'narrow' = 'short'): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: 'UTC', weekday: style }).format(new Date(`${iso}T00:00:00Z`));
}

/** A moment as a Lahore clock time, such as "7:41 am". */
export function clock(locale: Locale, at: Date, period = true): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK-u-nu-latn' : 'en-US', { timeZone: BUSINESS_TIME_ZONE, hour: 'numeric', minute: '2-digit', hour12: true })
    .formatToParts(at)
    .filter((part) => period || part.type !== 'dayPeriod')
    .map((part) => (part.type === 'dayPeriod' ? part.value.toLowerCase() : part.value))
    .join('')
    .trim();
}

/** The cut-off setting, "21:00", as "9 pm". */
export function cutoffText(locale: Locale, time: string): string {
  const [hour = 21, minute = 0] = time.split(':').map(Number);
  const text = clock(locale, new Date(Date.UTC(2026, 0, 1, hour - 5, minute)));
  return minute === 0 ? text.replace(':00', '') : text;
}

function dateOf(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE }).format(at);
}

/** "Today", "Yesterday", or "Wed 9 Dec". */
export function relativeDay(locale: Locale, at: string): string {
  const iso = dateOf(new Date(at));
  if (iso === todayIso()) {
    return t(locale, 'cust.home.today');
  }
  return iso === shiftIso(todayIso(), -1) ? t(locale, 'cust.tx.yesterday') : dayText(locale, iso);
}

export function stamp(locale: Locale, at: string): string {
  const moment = new Date(at);
  return `${dayText(locale, dateOf(moment))}, ${clock(locale, moment)}`;
}

const STATUS: Record<string, MessageKey> = {
  SCHEDULED: 'cust.status.scheduled',
  OUT: 'cust.status.out',
  DELIVERED: 'cust.status.delivered',
  FAILED: 'cust.status.failed',
  SKIPPED: 'cust.status.skipped',
  MISSED: 'cust.status.missed',
  PAUSED: 'cust.status.paused',
  ACTIVE: 'cust.status.active',
  CONFIRMED: 'cust.order.confirmed',
  PENDING: 'cust.order.pending',
  CANCELLED: 'cust.order.cancelledBadge',
};

export function statusText(locale: Locale, status: string): string {
  const key = STATUS[status];
  return key ? t(locale, key) : status;
}

export function slotText(locale: Locale, slot: string): string {
  return t(locale, slot === 'EVENING' ? 'cust.slot.evening' : 'cust.slot.morning');
}

const FAULTS: Record<string, MessageKey> = {
  'PIN is not correct': 'cust.error.pin',
  'Set a PIN before you pay': 'cust.pin.needed',
  'The code is not valid': 'cust.error.code',
  'This code has expired': 'cust.error.expired',
  'Too many wrong codes. Try again in 15 minutes': 'cust.error.attempts',
  'Wait a minute before asking for another code': 'cust.error.wait',
  'Phone number is not valid': 'cust.error.phone',
  'Too many attempts. Ask for a new code': 'cust.error.attempts',
  'Not enough balance': 'cust.error.balance',
  'That location is outside the delivery area': 'cust.error.area',
  'It is too late to change that day': 'cust.error.late',
  'That slot is not offered there': 'cust.error.slot',
  'It is too late to cancel this order': 'cust.error.late',
  'Promo code is not valid': 'cust.error.promo',
  'Top up your wallet to start this plan again': 'cust.error.hold',
  'No delivery is planned there on that day': 'cust.error.noDelivery',
  'That did not work': 'cust.error.generic',
};

/** Server messages are English. Known ones are shown in the customer's language. */
export function fault(locale: Locale, error: unknown): string {
  if (!(error instanceof Error)) {
    return t(locale, 'cust.error.generic');
  }
  if (!('status' in error)) {
    return t(locale, 'cust.error.network');
  }
  const key = FAULTS[error.message.replace(/\.$/, '')];
  return key ? t(locale, key) : locale === 'ur' ? t(locale, 'cust.error.generic') : error.message;
}
