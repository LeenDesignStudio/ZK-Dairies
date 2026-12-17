import { BUSINESS_TIME_ZONE, businessDateIso } from '@zk/shared';

export const FAIL_REASONS = ['nobody_home', 'refused', 'wrong_address', 'short_stock', 'unsafe', 'gate_closed', 'other'] as const;
export type FailReason = (typeof FAIL_REASONS)[number];

export const REPORT_CATEGORIES = ['VEHICLE', 'ACCIDENT', 'SHORT_STOCK', 'UNSAFE_AREA', 'OTHER'] as const;

/** Why the cash handed over differs from the cash collected. */
export const CASH_REASONS = ['CUSTOMER_SHORT', 'NO_CHANGE', 'FUEL_OR_REPAIR', 'LOST', 'OTHER'] as const;

export const STOP_CODE_ATTEMPTS = 5;
export const STOP_CODE_SENDS = 5;

/** A saved action older than this is stamped with the time it arrived. */
export const OFFLINE_MAX_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export const LOCATION_MIN_MS = 30_000;
export const LOCATION_GAP_MS = 45_000;

export type CountLine = { productId: string; qty: number };

export function isFailReason(value: string): value is FailReason {
  return (FAIL_REASONS as readonly string[]).includes(value);
}

export function countsMatch(expected: readonly CountLine[], given: readonly CountLine[]): boolean {
  const want = totals(expected);
  const got = totals(given);
  if (want.size !== got.size) {
    return false;
  }
  for (const [productId, qty] of want) {
    if (got.get(productId) !== qty) {
      return false;
    }
  }
  return true;
}

export function locationDue(last: Date | null, now: Date): boolean {
  if (last === null) {
    return true;
  }
  return now.getTime() - last.getTime() >= LOCATION_MIN_MS;
}

/** Morning is on time before 12:00 Karachi. Evening is on time before 21:00. */
export function onTime(slot: 'MORNING' | 'EVENING', at: Date): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(at),
  );
  return slot === 'MORNING' ? hour < 12 : hour < 21;
}

export function variance(handed: number, expected: number): number {
  return handed - expected;
}

/** What was planned for each product but not taken, when nothing extra was taken. Null when the count does not fit the route. */
export function loadShortage(expected: readonly CountLine[], given: readonly CountLine[]): CountLine[] | null {
  const want = totals(expected);
  const got = totals(given);
  if ([...got.keys()].some((productId) => !want.has(productId)) || [...want.keys()].some((productId) => !got.has(productId))) {
    return null;
  }
  const short: CountLine[] = [];
  for (const [productId, qty] of want) {
    const missing = qty - (got.get(productId) ?? 0);
    if (missing < 0) {
      return null;
    }
    if (missing > 0) {
      short.push({ productId, qty: missing });
    }
  }
  return short;
}

/** The time an action happened on the phone. A time the server cannot trust is replaced by now. */
export function actionTime(at: string | undefined, now: Date): Date {
  const parsed = at === undefined ? Number.NaN : Date.parse(at);
  if (Number.isNaN(parsed) || parsed > now.getTime() + CLOCK_SKEW_MS || parsed < now.getTime() - OFFLINE_MAX_MS) {
    return now;
  }
  return new Date(Math.min(parsed, now.getTime()));
}

export function percent(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

/** One decimal, so 4.75 shows as 4.8. */
export function averageStars(stars: readonly number[]): number | null {
  if (stars.length === 0) {
    return null;
  }
  return Math.round((stars.reduce((sum, star) => sum + star, 0) / stars.length) * 10) / 10;
}

/** Monday to Sunday of the week that holds this instant in Karachi. */
export function weekDays(now: Date): string[] {
  const today = new Date(`${businessDateIso(now)}T00:00:00.000Z`);
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000;
  return Array.from({ length: 7 }, (_, index) => new Date(monday + index * 86_400_000).toISOString().slice(0, 10));
}

/** A short number the rider and the customer can both read out. */
export function receiptNumber(id: string): string {
  return `RC-${id.slice(-6).toUpperCase()}`;
}

function totals(lines: readonly CountLine[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const line of lines) {
    sums.set(line.productId, (sums.get(line.productId) ?? 0) + line.qty);
  }
  return sums;
}
