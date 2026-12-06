import { describe, expect, it } from 'vitest';
import { ageBucket, aging, averageHours, deliveryLines, nextDay, rangeBounds, spanDays, stockLines, ticketLines } from './metrics.js';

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
    expect(ticketLines(
      [{ category: 'BILLING', count: 3 }],
      [{ category: 'BILLING', createdAt: '2026-12-06T00:00:00.000Z', updatedAt: '2026-12-06T04:00:00.000Z' }],
    )).toEqual([{ category: 'BILLING', opened: 3, resolved: 1, hours: 4 }]);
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
      status: 'DELIVERED' as const,
      count: 1,
    }));
    const started = performance.now();
    const lines = deliveryLines(rows);
    expect(performance.now() - started).toBeLessThan(200);
    expect(lines).toHaveLength(40);
    expect(lines.reduce((sum, line) => sum + line.delivered, 0)).toBe(10_000);
  });
});
