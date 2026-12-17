import { describe, expect, it } from 'vitest';
import { countsMatch, isFailReason, locationDue, onTime, variance } from './rules.js';
describe('rider run rules', () => {
    it('accepts a load-out only when every product count matches', () => {
        const expected = [
            { productId: 'milk', qty: 2 },
            { productId: 'milk', qty: 1 },
            { productId: 'small', qty: 4 },
        ];
        expect(countsMatch(expected, [{ productId: 'small', qty: 4 }, { productId: 'milk', qty: 3 }])).toBe(true);
        expect(countsMatch(expected, [{ productId: 'milk', qty: 3 }])).toBe(false);
        expect(isFailReason('nobody_home')).toBe(true);
        expect(isFailReason('late')).toBe(false);
    });
    it('keeps location pings at least 30 seconds apart', () => {
        const last = new Date('2026-12-07T08:00:00.000Z');
        expect(locationDue(null, last)).toBe(true);
        expect(locationDue(last, new Date('2026-12-07T08:00:29.000Z'))).toBe(false);
        expect(locationDue(last, new Date('2026-12-07T08:00:30.000Z'))).toBe(true);
    });
    it('counts a morning stop on time before noon and an evening stop before 21:00 Karachi', () => {
        expect(onTime('MORNING', new Date('2026-12-07T06:30:00.000Z'))).toBe(true);
        expect(onTime('MORNING', new Date('2026-12-07T07:00:00.000Z'))).toBe(false);
        expect(onTime('EVENING', new Date('2026-12-07T15:30:00.000Z'))).toBe(true);
        expect(onTime('EVENING', new Date('2026-12-07T16:00:00.000Z'))).toBe(false);
        expect(variance(900, 1000)).toBe(-100);
    });
});
