import { describe, expect, it } from 'vitest';
import { isoDate, orderAmount, spanDays, statementCsv, validPin, validStars } from './rules.js';

describe('customer app rules', () => {
  it('accepts a real calendar date and a 4 to 6 digit PIN', () => {
    expect(isoDate('2026-02-31')).toBeNull();
    expect(isoDate('2026-12-07')).toBe('2026-12-07');
    expect(spanDays('2026-12-07', '2026-12-10')).toBe(3);
    expect(spanDays('2026-12-10', '2026-12-07')).toBe(-3);
    expect(validPin('1234')).toBe(true);
    expect(validPin('12')).toBe(false);
    expect(validStars(5)).toBe(true);
    expect(validStars(0)).toBe(false);
  });

  it('prices an order in paisa and writes a statement of ledger amounts', () => {
    expect(orderAmount([{ qty: 2, price: 25000 }])).toBe(50000);
    expect(orderAmount([{ qty: 0, price: 25000 }])).toBeNull();
    expect(statementCsv([{ at: '2026-12-07T00:00:00.000Z', type: 'TOPUP', amount: 50000 }])).toBe(
      'date,type,amount\n2026-12-07T00:00:00.000Z,TOPUP,50000',
    );
  });
});
