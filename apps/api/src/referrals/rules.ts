import { randomInt } from 'node:crypto';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

/** Which charge a discount comes off. ANY means whichever comes first. */
export const REFERRAL_SCOPES = ['ANY', 'ORDER', 'DELIVERY'] as const;
export type ReferralScope = (typeof REFERRAL_SCOPES)[number];
export type ChargeKind = 'ORDER' | 'DELIVERY';

export type ReferralSettings = {
  /** Off: codes still link at signup, but no discount is taken until it is on again. */
  active: boolean;
  /** Which charge counts as the friend's first order. */
  friendScope: ReferralScope;
  /** Most a friend can save on the first order, in paisa. 0 means no limit. */
  friendMax: number;
  /** What the referrer saves on the next order, in paisa. */
  referrerAmount: number;
  /** Which charge counts as the referrer's next order. */
  referrerScope: ReferralScope;
};

export const DEFAULT_SETTINGS: ReferralSettings = {
  active: true,
  friendScope: 'ANY',
  friendMax: 0,
  referrerAmount: 1_000,
  referrerScope: 'ANY',
};

export function scopeCovers(scope: ReferralScope, kind: ChargeKind): boolean {
  return scope === 'ANY' || scope === kind;
}

export function isScope(value: unknown): value is ReferralScope {
  return typeof value === 'string' && (REFERRAL_SCOPES as readonly string[]).includes(value);
}

/**
 * The friend's discount: each line saves its product's rate on every unit, never more than the line costs.
 * A limit above 0 caps the whole discount.
 */
export function friendDiscount(
  lines: readonly { productId: string; qty: number; amount: number }[],
  rates: ReadonlyMap<string, number>,
  max: number,
): number {
  let total = 0;
  for (const line of lines) {
    const rate = rates.get(line.productId) ?? 0;
    if (rate < 1 || line.qty < 1 || line.amount < 1) {
      continue;
    }
    total += Math.min(line.qty * rate, line.amount);
  }
  return max > 0 ? Math.min(total, max) : total;
}

/** The friend's share comes first. The referrer's share fits in what is left, so the charge never goes below zero. */
export function splitDiscount(gross: number, friend: number, referrer: number): { friend: number; referrer: number } {
  const room = Math.max(0, gross);
  const first = Math.max(0, Math.min(friend, room));
  const second = Math.max(0, Math.min(referrer, room - first));
  return { friend: first, referrer: second };
}

export function newReferralCode(pick: (max: number) => number = randomInt): string {
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET.charAt(pick(CODE_ALPHABET.length));
  }
  return code;
}

/** What a customer typed, ready to look up: capitals, no spaces or dashes. */
export function normalCode(text: string): string {
  return text.replace(/[\s-]/g, '').toUpperCase();
}
