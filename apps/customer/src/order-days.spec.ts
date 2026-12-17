import { describe, expect, it } from 'vitest';
import type { Plan, Stop } from './client';
import { orderDays } from './order-days';

const plan = (id: string, addressId: string) => ({ id, addressId }) as Plan;
const stop = (subscriptionId: string, date: string, status = 'SCHEDULED') => ({ subscriptionId, date, status }) as Stop;

describe('orderDays', () => {
  const plans = [plan('a', 'home'), plan('b', 'office')];

  it('keeps only planned days at that address, once each', () => {
    const stops = [stop('a', '2026-12-19'), stop('a', '2026-12-18'), stop('a', '2026-12-18'), stop('b', '2026-12-20')];
    expect(orderDays(stops, plans, 'home', '2026-12-18')).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('leaves out skipped days and days past the cut-off', () => {
    const stops = [stop('a', '2026-12-17'), stop('a', '2026-12-18', 'SKIPPED'), stop('a', '2026-12-19')];
    expect(orderDays(stops, plans, 'home', '2026-12-18')).toEqual(['2026-12-19']);
  });
});
