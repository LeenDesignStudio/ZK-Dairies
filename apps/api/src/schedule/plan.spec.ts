import { describe, expect, it } from 'vitest';
import { planSchedule, type ExistingDelivery, type PlanSubscription } from './plan.js';

const active: PlanSubscription = {
  id: 'sub_01',
  slot: 'MORNING',
  qtyPerDay: 1,
  status: 'ACTIVE',
  startDate: '2026-03-01',
  zoneId: 'zone_dha',
  zoneSlots: ['MORNING', 'EVENING'],
  pauses: [],
};

function scheduled(date: string, status: ExistingDelivery['status'] = 'SCHEDULED'): ExistingDelivery {
  return {
    id: `del_${date}`,
    subscriptionId: 'sub_01',
    date,
    slot: 'MORNING',
    qty: 1,
    status,
    zoneId: 'zone_dha',
    riderId: 'rider_01',
  };
}

describe('delivery schedule', () => {
  it('skips a pause that overlaps the window and leaves the other days scheduled', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: [],
      subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-08' }] }],
      existing: [],
    });
    const byDate = Object.fromEntries(planned.map((row) => [row.date, row.status]));
    expect(byDate['2026-12-05']).toBe('SCHEDULED');
    expect(byDate['2026-12-06']).toBe('SKIPPED');
    expect(byDate['2026-12-07']).toBe('SKIPPED');
    expect(byDate['2026-12-08']).toBe('SKIPPED');
    expect(byDate['2026-12-09']).toBe('SCHEDULED');
    expect(planned).toHaveLength(7);
  });

  it('skips only the one day a WhatsApp skip covers', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: [],
      subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-06' }] }],
      existing: [],
    });
    expect(planned.find((row) => row.date === '2026-12-06')?.status).toBe('SKIPPED');
    expect(planned.find((row) => row.date === '2026-12-07')?.status).toBe('SCHEDULED');
  });

  it('skips a holiday for every subscription and keeps the rider already assigned', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: ['2026-12-07'],
      subscriptions: [active],
      existing: [scheduled('2026-12-07')],
    });
    const holiday = planned.find((row) => row.date === '2026-12-07');
    expect(holiday?.status).toBe('SKIPPED');
    expect(holiday?.riderId).toBe('rider_01');
    expect(planned.find((row) => row.date === '2026-12-06')?.status).toBe('SCHEDULED');
  });

  it('does not overwrite a delivery that is already out', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: ['2026-12-05'],
      subscriptions: [active],
      existing: [scheduled('2026-12-05', 'OUT')],
    });
    expect(planned.some((row) => row.date === '2026-12-05')).toBe(false);
  });

  it('removes a paused subscription and a cancelled one from the schedule', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: [],
      subscriptions: [
        { ...active, status: 'PAUSED' },
        { ...active, id: 'sub_02', status: 'CANCELLED' },
      ],
      existing: [{ ...scheduled('2026-12-05'), id: 'del_cancel', subscriptionId: 'sub_02' }],
    });
    expect(planned.every((row) => row.status === 'SKIPPED')).toBe(true);
    expect(planned.some((row) => row.subscriptionId === 'sub_02' && row.date === '2026-12-05')).toBe(true);
    expect(planned.some((row) => row.subscriptionId === 'sub_02' && row.date === '2026-12-06')).toBe(false);
  });

  it('skips a slot the zone does not offer', () => {
    const planned = planSchedule({
      today: '2026-12-05',
      holidays: [],
      subscriptions: [{ ...active, slot: 'EVENING', zoneSlots: ['MORNING'] }],
      existing: [{ ...scheduled('2026-12-05'), slot: 'EVENING' }],
    });
    expect(planned).toEqual([
      expect.objectContaining({ date: '2026-12-05', slot: 'EVENING', status: 'SKIPPED' }),
    ]);
  });

  it('is idempotent when the same window is planned again', () => {
    const input = {
      today: '2026-12-05',
      holidays: ['2026-12-07'],
      subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-06' }] }],
      existing: [scheduled('2026-12-05', 'OUT'), scheduled('2026-12-08')],
    };
    const first = planSchedule(input);
    const existing = [
      ...input.existing.filter((row) => row.status === 'OUT'),
      ...first.map((row, index) => ({ ...row, id: `next_${index}` })),
    ];
    expect(planSchedule({ ...input, existing })).toEqual(first);
  });
});
