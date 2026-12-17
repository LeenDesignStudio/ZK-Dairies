import { describe, expect, it } from 'vitest';
import { activeAt, churn, isoWeek, mondayOf, statusAt, stopSeconds, weekly } from './growth.js';
const day = (iso) => new Date(`${iso}T06:00:00.000Z`);
const plan = (customerId, created, changes = []) => ({
    customerId,
    createdAt: day(created),
    status: 'ACTIVE',
    changes: changes.map(([status, at]) => ({ status, at: day(at) })),
});
describe('growth', () => {
    const plans = [
        plan('a', '2026-10-01'),
        plan('b', '2026-10-01', [['ACTIVE', '2026-10-01'], ['PAUSED', '2026-11-20']]),
        plan('c', '2026-10-01', [['ACTIVE', '2026-10-01'], ['CANCELLED', '2026-11-25']]),
        plan('d', '2026-11-24'),
    ];
    it('reads a plan as it was on a date', () => {
        const paused = plans[1];
        expect(statusAt(paused, day('2026-09-01'))).toBeNull();
        expect(statusAt(paused, day('2026-11-01'))).toBe('ACTIVE');
        expect(statusAt(paused, day('2026-11-21'))).toBe('PAUSED');
        expect([...activeAt(plans, day('2026-12-01'))]).toEqual(['a', 'd']);
    });
    it('counts only customers who left as churn', () => {
        expect(churn(plans, day('2026-11-01'), day('2026-12-01'))).toBe(33.3);
        expect(churn(plans, day('2026-01-01'), day('2026-02-01'))).toBeNull();
    });
    it('groups starts and pauses into ISO weeks', () => {
        expect(isoWeek('2026-12-28')).toBe(53);
        expect(isoWeek('2027-01-04')).toBe(1);
        expect(mondayOf('2026-11-29')).toBe('2026-11-23');
        expect(weekly(plans, '2026-11-29', 2, (at) => at.toISOString().slice(0, 10))).toEqual([
            { week: 47, from: '2026-11-16', added: 0, paused: 1 },
            { week: 48, from: '2026-11-23', added: 1, paused: 0 },
        ]);
    });
    it('averages the time between stops and leaves out breaks', () => {
        const at = (minutes) => ({ riderId: 'r', date: '2026-12-01', at: minutes * 60_000 });
        expect(stopSeconds([at(0), at(2), at(5), at(60), at(61)]).get('r')).toBe(120);
        expect(stopSeconds([at(0)]).size).toBe(0);
    });
});
