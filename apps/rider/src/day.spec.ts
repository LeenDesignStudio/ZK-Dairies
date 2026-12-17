import { describe, expect, it } from 'vitest';
import { currentRoute, nextStop, withWaiting, type Day, type Stop } from './day';
import type { Meta, OutboxItem } from './queue';

function stop(id: string, index: number, status = 'OUT'): Stop {
  return {
    id,
    index,
    customerId: `cus_${id}`,
    name: id,
    address: '',
    instructions: '',
    product: 'Milk',
    unit: '1L',
    qty: 1,
    status,
    reason: null,
    doneAt: null,
    lat: '31.5',
    lng: '74.4',
    extras: [],
    wallet: null,
    cashDue: 0,
  };
}

const day: Day = {
  home: {
    name: 'Ali',
    phone: '',
    zones: [],
    shiftOpen: true,
    startedAt: null,
    minutes: 0,
    total: 3,
    delivered: 0,
    failed: 0,
    failReason: null,
    missed: 0,
    skipped: 0,
    returned: 0,
    onTimeRate: null,
    rating: null,
    collected: 1000,
    invoiceCash: 1000,
    walletCash: 0,
    handed: 0,
    closed: false,
    cashExpected: 0,
    receivers: [],
  },
  routes: [
    { id: 'am', slot: 'MORNING', zones: [], loaded: false, km: null, load: [{ productId: 'milk', name: 'Milk', unit: '1L', qty: 3, taken: 3 }], stops: [stop('a', 1), stop('b', 2), stop('c', 3)] },
    { id: 'pm', slot: 'EVENING', zones: [], loaded: false, km: null, load: [], stops: [stop('d', 1)] },
  ],
  cash: [],
};

function waiting(meta: Meta, body: unknown = {}, state: OutboxItem['state'] = 'WAITING'): OutboxItem {
  return { id: `${meta.action}-${meta.stopId ?? ''}`, path: '', body: JSON.stringify(body), at: '2026-12-07T03:00:00.000Z', meta, state, note: '' };
}

describe('the day with actions still on the phone', () => {
  it('shows a saved delivery as done and moves on to the next stop', () => {
    const view = withWaiting(day, [
      waiting({ action: 'LOAD' }, { routeId: 'am', lines: [{ productId: 'milk', qty: 2 }] }),
      waiting({ action: 'DELIVER', stopId: 'a' }),
      waiting({ action: 'DELIVER', stopId: 'b' }, {}, 'REJECTED'),
    ]);
    const route = currentRoute(view.routes);
    expect(route?.loaded).toBe(true);
    expect(route?.load[0]?.taken).toBe(2);
    expect(route && nextStop(route)?.id).toBe('b');
    expect(view.home.delivered).toBe(1);
  });

  it('moves a stop for later to the end and renumbers the rest', () => {
    const route = withWaiting(day, [waiting({ action: 'LATER', stopId: 'a' })]).routes[0];
    expect(route?.stops.map((row) => `${row.index}${row.id}`)).toEqual(['1b', '2c', '3a']);
  });

  it('adds saved cash to the total and keeps wallet and bill cash apart', () => {
    const view = withWaiting(day, [waiting({ action: 'WALLET', name: 'Sara' }, { amount: 500 }), waiting({ action: 'CASH', name: 'Omar' }, { amount: 200 })]);
    expect(view.home).toMatchObject({ collected: 1700, invoiceCash: 1200, walletCash: 500 });
    expect(view.cash.map((line) => line.name)).toEqual(['Omar', 'Sara']);
  });

  it('goes to the evening run once the morning is finished', () => {
    const done = { ...day, routes: day.routes.map((route) => (route.id === 'am' ? { ...route, stops: route.stops.map((row) => ({ ...row, status: 'DELIVERED' })) } : route)) };
    expect(currentRoute(done.routes)?.id).toBe('pm');
    expect(currentRoute([])).toBeNull();
  });
});
