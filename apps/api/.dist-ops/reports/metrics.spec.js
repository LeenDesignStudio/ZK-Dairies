import { describe, expect, it } from 'vitest';
import { ageBucket, dailyAmounts, aging, averageHours, cohortLines, creditLines, deliveryLines, deliveredOnTime, demandLines, methodTotals, nextDay, productSales, rangeBounds, riderLines, spanDays, stockLines, ticketLines, walletBalances, } from './metrics.js';
describe('report metrics', () => {
    it('counts delivered, failed and missed stops for each zone, slot and rider', () => {
        const lines = deliveryLines([
            { zone: 'DHA', slot: 'MORNING', rider: 'Ali', status: 'DELIVERED', count: 4 },
            { zone: 'DHA', slot: 'MORNING', rider: 'Ali', status: 'MISSED', count: 1 },
            { zone: 'Gulberg', slot: 'EVENING', rider: 'Unassigned', status: 'FAILED', count: 2 },
        ]);
        expect(lines).toEqual([
            { zone: 'DHA', slot: 'MORNING', rider: 'Ali', delivered: 4, failed: 0, missed: 1 },
            { zone: 'Gulberg', slot: 'EVENING', rider: 'Unassigned', delivered: 0, failed: 2, missed: 0 },
        ]);
    });
    it('splits collections across the days in the range', () => {
        const days = dailyAmounts([
            { date: '2026-12-07', amount: 100 },
            { date: '2026-12-07', amount: 50 },
            { date: '2026-12-09', amount: 20 },
            { date: '2026-12-06', amount: 999 },
        ], '2026-12-07', '2026-12-09');
        expect(days).toEqual([
            { date: '2026-12-07', amount: 150 },
            { date: '2026-12-08', amount: 0 },
            { date: '2026-12-09', amount: 20 },
        ]);
        expect(days.reduce((sum, day) => sum + day.amount, 0)).toBe(170);
    });
    it('puts day 7, 14 and 30 in the earlier bucket and day 31 in 30+', () => {
        expect(ageBucket(0)).toBe('0-7');
        expect(ageBucket(7)).toBe('0-7');
        expect(ageBucket(8)).toBe('8-14');
        expect(ageBucket(14)).toBe('8-14');
        expect(ageBucket(15)).toBe('15-30');
        expect(ageBucket(30)).toBe('15-30');
        expect(ageBucket(31)).toBe('30+');
        expect(aging([
            { days: 2, remaining: 50000 },
            { days: 2, remaining: 0 },
            { days: 40, remaining: 10000 },
        ])).toEqual([
            { bucket: '0-7', count: 1, amount: 50000 },
            { bucket: '8-14', count: 0, amount: 0 },
            { bucket: '15-30', count: 0, amount: 0 },
            { bucket: '30+', count: 1, amount: 10000 },
        ]);
    });
    it('averages resolution time and leaves an empty set blank', () => {
        expect(averageHours([])).toBeNull();
        expect(averageHours([
            { createdAt: '2026-12-06T00:00:00.000Z', updatedAt: '2026-12-06T03:00:00.000Z' },
            { createdAt: '2026-12-06T00:00:00.000Z', updatedAt: '2026-12-06T01:00:00.000Z' },
        ])).toBe(2);
    });
    it('splits stock into received, loaded, returned and waste', () => {
        expect(stockLines([
            { product: '1L', type: 'IN', qty: 20 },
            { product: '1L', type: 'OUT_TO_ROUTE', qty: 15 },
            { product: '1L', type: 'RETURN', qty: 1 },
            { product: '1L', type: 'WASTE', qty: 2 },
        ])).toEqual([{ product: '1L', received: 20, loaded: 15, returned: 1, waste: 2 }]);
    });
    it('counts opened tickets and the average time to resolve each category', () => {
        expect(ticketLines([{ category: 'BILLING', count: 3 }], [{ category: 'BILLING', createdAt: '2026-12-06T00:00:00.000Z', updatedAt: '2026-12-06T04:00:00.000Z' }])).toEqual([{ category: 'BILLING', opened: 3, resolved: 1, hours: 4 }]);
    });
    it('uses Karachi midnight for a date range and rejects nothing inside one day', () => {
        expect(nextDay('2026-12-31')).toBe('2027-01-01');
        expect(spanDays('2026-12-06', '2026-12-14')).toBe(8);
        const bounds = rangeBounds('2026-12-14', '2026-12-14');
        expect(bounds.start.toISOString()).toBe('2026-12-13T19:00:00.000Z');
        expect(bounds.end.toISOString()).toBe('2026-12-14T19:00:00.000Z');
    });
    it('summarises 10,000 delivery rows in one pass', () => {
        const rows = Array.from({ length: 10_000 }, (_, index) => ({
            zone: 'DHA',
            slot: Math.floor(index / 20) % 2 === 0 ? 'MORNING' : 'EVENING',
            rider: `rider_${index % 20}`,
            status: 'DELIVERED',
            count: 1,
        }));
        const started = performance.now();
        const lines = deliveryLines(rows);
        expect(performance.now() - started).toBeLessThan(200);
        expect(lines).toHaveLength(40);
        expect(lines.reduce((sum, line) => sum + line.delivered, 0)).toBe(10_000);
    });
    it('splits wallet balances into credit, debit and zero', () => {
        expect(walletBalances([{ balance: 100 }, { balance: -40 }, { balance: 0 }])).toEqual([
            { kind: 'positive', count: 1, amount: 100 },
            { kind: 'negative', count: 1, amount: -40 },
            { kind: 'zero', count: 1, amount: 0 },
        ]);
    });
    it('keeps a zero credit type and ignores a top-up', () => {
        expect(creditLines([{ type: 'REFUND', count: 2, amount: 500 }, { type: 'TOPUP', count: 9, amount: 900 }])).toEqual([
            { type: 'CREDIT', count: 0, amount: 0 },
            { type: 'REFUND', count: 2, amount: 500 },
            { type: 'PROMO', count: 0, amount: 0 },
            { type: 'REFERRAL', count: 0, amount: 0 },
            { type: 'CASHBACK', count: 0, amount: 0 },
            { type: 'LOYALTY', count: 0, amount: 0 },
            { type: 'DEPOSIT', count: 0, amount: 0 },
            { type: 'ADJUSTMENT', count: 0, amount: 0 },
        ]);
    });
    it('sorts methods and adds amounts that share a name', () => {
        expect(methodTotals([
            { method: 'card', count: 1, amount: 100 },
            { method: 'cash', count: 1, amount: 50 },
            { method: 'card', count: 1, amount: 25 },
        ])).toEqual([
            { method: 'card', count: 2, amount: 125 },
            { method: 'cash', count: 1, amount: 50 },
        ]);
    });
    it('counts a paused subscription as started and not retained', () => {
        expect(cohortLines([
            { month: '2026-12', status: 'ACTIVE' },
            { month: '2026-12', status: 'PAUSED' },
            { month: '2026-12', status: 'CANCELLED' },
            { month: '2026-11', status: 'ACTIVE' },
        ])).toEqual([
            { cohort: '2026-11', started: 1, active: 1, cancelled: 0, retained: 100 },
            { cohort: '2026-12', started: 3, active: 1, cancelled: 1, retained: 33.3 },
        ]);
    });
    it('adds demand and delivered quantity for one zone and slot', () => {
        expect(demandLines([
            { zone: 'DHA', slot: 'MORNING', qty: 4, delivered: 0 },
            { zone: 'DHA', slot: 'MORNING', qty: 3, delivered: 3 },
        ])).toEqual([{ zone: 'DHA', slot: 'MORNING', demand: 7, delivered: 3 }]);
    });
    it('treats 12:00 and the next morning as late, and a missing time as not on time', () => {
        expect(deliveredOnTime('MORNING', '2026-12-07T06:59:00.000Z', '2026-12-07')).toBe(true);
        expect(deliveredOnTime('MORNING', '2026-12-07T07:00:00.000Z', '2026-12-07')).toBe(false);
        expect(deliveredOnTime('EVENING', '2026-12-07T15:59:00.000Z', '2026-12-07')).toBe(true);
        expect(deliveredOnTime('EVENING', '2026-12-07T16:00:00.000Z', '2026-12-07')).toBe(false);
        expect(deliveredOnTime('MORNING', '2026-12-08T06:00:00.000Z', '2026-12-07')).toBe(false);
        expect(riderLines([
            { rider: 'Ali', status: 'DELIVERED', slot: 'MORNING', date: '2026-12-07', completedAt: '2026-12-07T06:30:00.000Z', stars: 5 },
            { rider: 'Ali', status: 'DELIVERED', slot: 'MORNING', date: '2026-12-07', completedAt: null, stars: 3 },
            { rider: 'Ali', status: 'FAILED', slot: 'MORNING', date: '2026-12-07', completedAt: null, stars: null },
        ])).toEqual([{ rider: 'Ali', completed: 2, onTime: 50, rating: 4, minutes: 690 }]);
    });
    it('adds invoice and order lines for the same product', () => {
        expect(productSales([
            { product: 'Full cream milk', addon: false, qty: 2, amount: 400 },
            { product: 'Yogurt', addon: true, qty: 1, amount: 80 },
            { product: 'Yogurt', addon: true, qty: 1, amount: 80 },
        ])).toEqual([
            { product: 'Full cream milk', addon: 'no', qty: 2, amount: 400 },
            { product: 'Yogurt', addon: 'yes', qty: 2, amount: 160 },
        ]);
    });
});
