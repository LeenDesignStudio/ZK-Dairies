import { BUSINESS_TIME_ZONE } from '@zk/shared';

export const FAIL_REASONS = ['nobody_home', 'refused', 'wrong_address', 'gate_closed', 'other'] as const;
export type FailReason = (typeof FAIL_REASONS)[number];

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

function totals(lines: readonly CountLine[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const line of lines) {
    sums.set(line.productId, (sums.get(line.productId) ?? 0) + line.qty);
  }
  return sums;
}
