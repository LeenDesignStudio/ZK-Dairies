import { describe, expect, it } from 'vitest';
import { canMarkPaid, payoutAmount } from './payout.js';

describe('rider payouts', () => {
  it('pays the per-delivery rate for the period and only an open statement can be marked paid', () => {
    expect(payoutAmount(12, 5_000)).toBe(60_000);
    expect(payoutAmount(0, 5_000)).toBe(0);
    expect(payoutAmount(4, 0)).toBeNull();
    expect(canMarkPaid('OPEN')).toBe(true);
    expect(canMarkPaid('PAID')).toBe(false);
  });
});
