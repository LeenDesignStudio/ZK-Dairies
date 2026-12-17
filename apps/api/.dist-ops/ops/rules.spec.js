import { describe, expect, it } from 'vitest';
import { canDecide, matchSettlement, parseSettlement, polygonFromPoints, lateMinutes, settlementStatus } from './rules.js';
describe('operations rules', () => {
    it('refuses the requester and a request that is already decided', () => {
        expect(canDecide('user_a', 'user_b', 'PENDING')).toBe('ok');
        expect(canDecide('user_a', 'user_a', 'PENDING')).toBe('self');
        expect(canDecide('user_a', 'user_b', 'APPROVED')).toBe('closed');
    });
    it('closes a polygon and rejects a line', () => {
        const polygon = polygonFromPoints([
            { lat: 31.5, lng: 74.3 },
            { lat: 31.6, lng: 74.3 },
            { lat: 31.6, lng: 74.4 },
        ]);
        expect(polygon?.coordinates[0]).toHaveLength(4);
        expect(polygon?.coordinates[0]?.[0]).toEqual([74.3, 31.5]);
        expect(polygonFromPoints([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }])).toBeNull();
    });
    it('matches a settlement file and flags a different amount, a missing reference, and a top-up left out of the file', () => {
        const parsed = parseSettlement('gatewayRef,amount\nref_ok,50000\nref_bad,40000\nref_none,1000\n');
        expect(parsed.errors).toEqual([]);
        const hits = matchSettlement(parsed.lines, [
            { id: 'top_ok', gatewayRef: 'ref_ok', amount: 50000, status: 'CONFIRMED' },
            { id: 'top_bad', gatewayRef: 'ref_bad', amount: 50000, status: 'CONFIRMED' },
            { id: 'top_left', gatewayRef: 'ref_left', amount: 2000, status: 'CONFIRMED' },
            { id: 'top_wait', gatewayRef: 'ref_wait', amount: 2000, status: 'PENDING' },
        ]);
        expect(hits.map((hit) => hit.flag)).toEqual(['matched', 'amount', 'missing', 'extra']);
        expect(hits.find((hit) => hit.ref === 'ref_wait')).toBeUndefined();
    });
});
describe('settlement files', () => {
    it('reads a fee column and refuses one larger than the amount', () => {
        const parsed = parseSettlement('gatewayRef,amount,fee\nJC-1,100000,1500\nJC-2,100,900');
        expect(parsed.lines).toEqual([{ ref: 'JC-1', amount: 100_000, fee: 1_500 }]);
        expect(parsed.errors).toEqual(['Row 3 has a fee that is not a whole paisa amount']);
    });
    it('waits for a file before calling anything unmatched', () => {
        expect(settlementStatus({ count: 4, imported: false, unmatched: 0 })).toBe('WAITING');
        expect(settlementStatus({ count: 4, imported: true, unmatched: 0 })).toBe('MATCHED');
        expect(settlementStatus({ count: 4, imported: true, unmatched: 1 })).toBe('UNMATCHED');
        expect(settlementStatus({ count: 0, imported: false, unmatched: 0 })).toBe('NONE');
    });
});
describe('late riders', () => {
    it('counts minutes after the slot ends, and only with stops left', () => {
        const now = new Date('2026-12-17T07:25:00.000Z');
        expect(lateMinutes(['MORNING', 'EVENING'], now)).toBe(25);
        expect(lateMinutes(['EVENING'], now)).toBeNull();
        expect(lateMinutes([], now)).toBeNull();
    });
});
