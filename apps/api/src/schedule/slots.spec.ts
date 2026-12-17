import { describe, expect, it } from 'vitest';
import { closedDays } from './closures.js';
import { DEFAULT_SLOTS, hoursText, readSlots, slotSettingsSchema } from './slots.js';

describe('slot hours', () => {
  it('writes the hours the way a customer reads them', () => {
    expect(hoursText(DEFAULT_SLOTS, 'MORNING')).toBe('6–9 am');
    expect(hoursText(DEFAULT_SLOTS, 'EVENING')).toBe('5–8 pm');
    expect(hoursText(DEFAULT_SLOTS, 'EVENING', 'roman')).toBe('5–8');
    expect(hoursText({ ...DEFAULT_SLOTS, morning: { from: '11:30', to: '14:00' } }, 'MORNING')).toBe('11:30 am–2 pm');
  });

  it('refuses a slot that ends before it starts, and falls back when the saved value is broken', () => {
    expect(slotSettingsSchema.safeParse({ ...DEFAULT_SLOTS, morning: { from: '09:00', to: '06:00' } }).success).toBe(false);
    expect(readSlots({ morning: 'early' })).toEqual(DEFAULT_SLOTS);
  });
});

describe('closed days', () => {
  const eid = { date: new Date('2026-12-25T00:00:00.000Z'), zoneIds: [], slots: ['MORNING', 'EVENING'] };

  it('closes the listed holidays only, as before, unless told otherwise', () => {
    expect(closedDays([eid], DEFAULT_SLOTS, '2026-12-17').map((row) => row.date)).toEqual(['2026-12-25']);
    expect(closedDays([eid], { ...DEFAULT_SLOTS, holidays: true }, '2026-12-17')).toEqual([]);
  });

  it('closes every Sunday when the dairy does not deliver on Sundays', () => {
    const dates = closedDays([eid], { ...DEFAULT_SLOTS, sundays: false }, '2026-12-17').map((row) => row.date);
    expect(dates).toEqual(['2026-12-20', '2026-12-25', '2026-12-27', '2027-01-03', '2027-01-10']);
  });
});
