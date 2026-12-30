import { describe, expect, it } from 'vitest';
import { friendDiscount, isScope, newReferralCode, normalCode, scopeCovers, splitDiscount } from './rules.js';

describe('signup referral rules', () => {
  it('takes the rate off every unit of a product that has one', () => {
    const rates = new Map([
      ['yogurt', 1_000],
      ['milk', 500],
    ]);
    const lines = [
      { productId: 'yogurt', qty: 2, amount: 64_000 },
      { productId: 'milk', qty: 3, amount: 84_000 },
      { productId: 'butter', qty: 1, amount: 45_000 },
    ];
    expect(friendDiscount(lines, rates, 0)).toBe(2 * 1_000 + 3 * 500);
  });

  it('never saves more than a line costs, and keeps to the limit', () => {
    const rates = new Map([['cheap', 5_000]]);
    expect(friendDiscount([{ productId: 'cheap', qty: 2, amount: 6_000 }], rates, 0)).toBe(6_000);
    expect(friendDiscount([{ productId: 'cheap', qty: 10, amount: 100_000 }], rates, 20_000)).toBe(20_000);
    expect(friendDiscount([{ productId: 'cheap', qty: 0, amount: 0 }], rates, 0)).toBe(0);
  });

  it('gives the friend their share first and keeps the charge at zero or more', () => {
    expect(splitDiscount(10_000, 3_000, 1_000)).toEqual({ friend: 3_000, referrer: 1_000 });
    expect(splitDiscount(3_500, 3_000, 1_000)).toEqual({ friend: 3_000, referrer: 500 });
    expect(splitDiscount(2_000, 3_000, 1_000)).toEqual({ friend: 2_000, referrer: 0 });
    expect(splitDiscount(0, 3_000, 1_000)).toEqual({ friend: 0, referrer: 0 });
  });

  it('counts a charge only when the setting covers it', () => {
    expect(scopeCovers('ANY', 'ORDER')).toBe(true);
    expect(scopeCovers('ANY', 'DELIVERY')).toBe(true);
    expect(scopeCovers('ORDER', 'DELIVERY')).toBe(false);
    expect(scopeCovers('DELIVERY', 'DELIVERY')).toBe(true);
    expect(isScope('ORDER')).toBe(true);
    expect(isScope('order')).toBe(false);
  });

  it('makes 8-character codes with no look-alike letters and reads typed codes loosely', () => {
    const code = newReferralCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(newReferralCode(() => 0)).toBe('AAAAAAAA');
    expect(normalCode(' abcd-ef 12 ')).toBe('ABCDEF12');
  });
});
