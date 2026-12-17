import { t, type Locale, type MessageKey } from '@zk/i18n';
import { BUSINESS_TIME_ZONE, formatPaisa } from '@zk/shared';

/** Fill {name} style gaps in a message. */
export function say(locale: Locale, key: MessageKey, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(locale, key));
}

/** Whole rupees are shown without the paisa. */
export function money(locale: Locale, paisa: number): string {
  return formatPaisa(paisa, locale).replace(/\.00$/, '');
}

function part(locale: Locale, at: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { timeZone: BUSINESS_TIME_ZONE, ...options }).format(at);
}

/** 5:52 am */
export function clock(locale: Locale, iso: string | Date): string {
  const at = typeof iso === 'string' ? new Date(iso) : iso;
  return part(locale, at, { hour: 'numeric', minute: '2-digit', hour12: true });
}

/** Sun 6 Dec */
export function dayLabel(locale: Locale, at: Date): string {
  return part(locale, at, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
}

/** Mar 2026 */
export function monthLabel(locale: Locale, iso: string): string {
  return part(locale, new Date(iso), { month: 'short', year: 'numeric' });
}

export function weekdayLetter(locale: Locale, isoDate: string): string {
  return part(locale, new Date(`${isoDate}T12:00:00.000+05:00`), { weekday: 'narrow' });
}

export function greeting(locale: Locale, at: Date, name: string): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(at));
  const key = hour < 12 ? 'run.hello.morning' : hour < 17 ? 'run.hello.afternoon' : 'run.hello.evening';
  return say(locale, key, { name: name.split(' ')[0] ?? name });
}

export function slotName(locale: Locale, slot: string): string {
  return t(locale, slot === 'EVENING' ? 'run.evening' : 'run.morning');
}

/** 2 × 1L */
export function amountOf(qty: number, unit: string): string {
  return `${qty} × ${unit}`;
}

export function duration(locale: Locale, minutes: number): string {
  return minutes < 60 ? say(locale, 'run.minutes', { minutes }) : say(locale, 'run.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

export function distance(locale: Locale, meters: number): string {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} ${t(locale, 'run.km')}`;
}

const REASONS: Record<string, MessageKey> = {
  nobody_home: 'run.reason.nobody_home',
  refused: 'run.reason.refused',
  wrong_address: 'run.reason.wrong_address',
  short_stock: 'run.reason.short_stock',
  unsafe: 'run.reason.unsafe',
  gate_closed: 'run.reason.gate_closed',
};

export function reasonName(locale: Locale, reason: string | null): string {
  return t(locale, REASONS[reason ?? ''] ?? 'run.reason.other');
}

/** Rupees as typed, with or without commas, in paisa. Null when it is not an amount. */
export function paisaOf(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) {
    return null;
  }
  const [rupees = '0', rest = ''] = clean.split('.');
  return Number(rupees) * 100 + Number(rest.padEnd(2, '0'));
}

/** Paisa as an editable number of rupees. */
export function rupeesText(paisa: number): string {
  return paisa % 100 === 0 ? String(paisa / 100) : (paisa / 100).toFixed(2);
}
