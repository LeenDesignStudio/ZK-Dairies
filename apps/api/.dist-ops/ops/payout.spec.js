import { describe, expect, it } from 'vitest';
import { payPeriod, payoutTotal } from './payout.js';
describe('rider payouts', () => {
    it('adds the bonus and takes off deductions', () => {
        expect(payoutTotal({ deliveries: 512, ratePaisa: 5_500, bonus: 200_000, deductions: 0 })).toBe(3_016_000);
        expect(payoutTotal({ deliveries: 468, ratePaisa: 5_500, bonus: 150_000, deductions: 50_000 })).toBe(2_674_000);
        expect(payoutTotal({ deliveries: 0, ratePaisa: 5_500, bonus: 0, deductions: 0 })).toBe(0);
    });
    it('refuses to pay less than nothing, or part of a paisa', () => {
        expect(payoutTotal({ deliveries: 1, ratePaisa: 5_500, bonus: 0, deductions: 6_000 })).toBeNull();
        expect(payoutTotal({ deliveries: 1, ratePaisa: 5_500.5, bonus: 0, deductions: 0 })).toBeNull();
        expect(payoutTotal({ deliveries: -1, ratePaisa: 5_500, bonus: 0, deductions: 0 })).toBeNull();
    });
    it('splits a month at the 15th', () => {
        expect(payPeriod('2026-12-15')).toEqual({ from: '2026-12-01', to: '2026-12-15' });
        expect(payPeriod('2026-12-16')).toEqual({ from: '2026-12-16', to: '2026-12-31' });
        expect(payPeriod('2027-02-20')).toEqual({ from: '2027-02-16', to: '2027-02-28' });
    });
});
