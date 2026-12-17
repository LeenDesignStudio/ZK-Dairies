import { describe, expect, it, vi } from 'vitest';

vi.mock('@zk/mobile-ui', () => ({}));
vi.mock('lucide-react-native', () => ({}));
vi.mock('react-native', () => ({}));
vi.mock('./ui', () => ({}));

const { shiftMonth, weeksOf } = await import('./month');

describe('month grid', () => {
  it('covers the month in whole Monday-first weeks', () => {
    const weeks = weeksOf('2026-12');
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toBe('2026-11-30');
    expect(weeks[4]?.[6]).toBe('2027-01-03');
    expect(weeksOf('2027-02')).toHaveLength(4);
  });

  it('moves across a year end', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
});
