const DAY_MS = 24 * 60 * 60 * 1000;

export function isoDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return value;
}

export function spanDays(from: string, to: string): number | null {
  const start = isoDate(from);
  const end = isoDate(to);
  if (!start || !end) {
    return null;
  }
  return Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / DAY_MS);
}

export function validPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function validStars(stars: number): boolean {
  return Number.isInteger(stars) && stars >= 1 && stars <= 5;
}

export function orderAmount(lines: readonly { qty: number; price: number }[]): number | null {
  let total = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || !Number.isInteger(line.price) || line.price < 0) {
      return null;
    }
    total += line.qty * line.price;
  }
  return total;
}

export function statementCsv(rows: readonly { at: string; type: string; amount: number }[]): string {
  const lines = ['date,type,amount'];
  for (const row of rows) {
    lines.push(`${row.at},${row.type},${row.amount}`);
  }
  return lines.join('\n');
}

export function asDay(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dayIso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export type Cost = { price: number; qtyPerDay: number; days: readonly number[] };

/** Whole days of milk the balance covers at the customer's current plans. Null when nothing is running. */
export function daysOfMilk(balance: number, plans: readonly Cost[]): number | null {
  const weekly = plans.reduce((sum, plan) => sum + plan.price * plan.qtyPerDay * plan.days.length, 0);
  if (weekly < 1) {
    return null;
  }
  return Math.max(0, Math.floor((balance * 7) / weekly));
}

/** First and last day of a `2026-12` month, or null. */
export function monthRange(month: string): { from: string; to: string } | null {
  const from = /^\d{4}-\d{2}$/.test(month) ? isoDate(`${month}-01`) : null;
  if (!from) {
    return null;
  }
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year ?? 1970, number ?? 1, 0));
  return { from, to: dayIso(last) };
}

/** Midnight in Asia/Karachi at the start of a business date. Pakistan has no daylight saving. */
export function dayStart(iso: string): Date {
  return new Date(`${iso}T00:00:00.000+05:00`);
}

export type Span = { id: string; fromDate: string; toDate: string };

/**
 * What to do with a plan's pauses when the customer resumes from `from`.
 * Past days stay as they were, so the history does not change.
 */
export function resumeFrom(pauses: readonly Span[], from: string, before: string): { remove: string[]; shorten: { id: string; toDate: string }[] } {
  const open = pauses.filter((pause) => pause.toDate >= from);
  return {
    remove: open.filter((pause) => pause.fromDate >= from).map((pause) => pause.id),
    shorten: open.filter((pause) => pause.fromDate < from).map((pause) => ({ id: pause.id, toDate: before })),
  };
}
