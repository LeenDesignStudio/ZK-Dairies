import { describe, expect, it } from 'vitest';
import { canDecide, matchSettlement, parseSettlement, polygonFromPoints } from './rules.js';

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
