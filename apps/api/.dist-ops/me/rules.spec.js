import { describe, expect, it } from 'vitest';
import { dayStart, daysOfMilk, isoDate, monthRange, orderAmount, resumeFrom, spanDays, statementCsv, validPin, validStars } from './rules.js';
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
        expect(statementCsv([{ at: '2026-12-07T00:00:00.000Z', type: 'TOPUP', amount: 50000 }])).toBe('date,type,amount\n2026-12-07T00:00:00.000Z,TOPUP,50000');
    });
});
describe('customer app money and plan rules', () => {
    it('counts whole days of milk from the weekly cost, and nothing without a plan', () => {
        const daily = { price: 28_000, qtyPerDay: 1, days: [1, 2, 3, 4, 5, 6, 7] };
        expect(daysOfMilk(385_000, [daily])).toBe(13);
        expect(daysOfMilk(28_000, [{ ...daily, days: [1] }])).toBe(7);
        expect(daysOfMilk(-500, [daily])).toBe(0);
        expect(daysOfMilk(385_000, [])).toBeNull();
    });
    it('finds the ends of a month and the Karachi start of a day', () => {
        expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
        expect(monthRange('2026-13')).toBeNull();
        expect(dayStart('2026-12-01').toISOString()).toBe('2026-11-30T19:00:00.000Z');
    });
    it('resumes without rewriting paused days that already passed', () => {
        const pauses = [
            { id: 'old', fromDate: '2026-12-01', toDate: '2026-12-02' },
            { id: 'now', fromDate: '2026-12-10', toDate: '2026-12-30' },
            { id: 'later', fromDate: '2027-01-05', toDate: '2027-01-06' },
        ];
        expect(resumeFrom(pauses, '2026-12-18', '2026-12-17')).toEqual({ remove: ['later'], shorten: [{ id: 'now', toDate: '2026-12-17' }] });
    });
});
