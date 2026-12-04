import { describe, expect, it } from 'vitest';
import { earliestStartDate } from './cutoff.js';

describe('cutoff', () => {
  it('keeps today before the cutoff and moves to the next day at the cutoff, including midnight Karachi', () => {
    const midnight = new Date('2026-12-03T19:00:00.000Z');
    const morningCutoff = new Date('2026-12-04T00:00:00.000Z');
    const eveningCutoff = new Date('2026-12-04T09:00:00.000Z');
    expect(earliestStartDate(midnight, '05:00')).toBe('2026-12-04');
    expect(earliestStartDate(morningCutoff, '05:00')).toBe('2026-12-05');
    expect(earliestStartDate(morningCutoff, '14:00')).toBe('2026-12-04');
    expect(earliestStartDate(eveningCutoff, '14:00')).toBe('2026-12-05');
  });
});
