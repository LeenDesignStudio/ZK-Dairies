import { describe, expect, it } from 'vitest';
import { stepOf } from './track-steps';

describe('stepOf', () => {
  it('follows the delivery from loading to the door', () => {
    const base = { stopsAway: null, loadedAt: null, rider: null };
    expect(stepOf({ ...base, status: 'SCHEDULED' })).toBe(-1);
    expect(stepOf({ ...base, status: 'SCHEDULED', loadedAt: '2026-12-18T01:10:00Z' })).toBe(0);
    expect(stepOf({ ...base, status: 'OUT', stopsAway: 4 })).toBe(1);
    expect(stepOf({ ...base, status: 'OUT', stopsAway: 1 })).toBe(2);
    expect(stepOf({ ...base, status: 'OUT', stopsAway: 4, rider: { etaSeconds: 240 } })).toBe(1);
    expect(stepOf({ ...base, status: 'OUT', rider: { etaSeconds: 240 } })).toBe(2);
    expect(stepOf({ ...base, status: 'DELIVERED' })).toBe(3);
  });
});
