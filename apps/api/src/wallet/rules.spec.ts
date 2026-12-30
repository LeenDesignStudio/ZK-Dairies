import { describe, expect, it } from 'vitest';
import {
  balanceFloor,
  crossedBelow,
  decidePost,
  deliveryDrafts,
  graceMs,
  lowSince,
  netCharged,
  pauseLine,
  shouldPause,
} from './rules.js';

const DAY = graceMs(1);

describe('wallet floor', () => {
  it('keeps a customer minimum ahead of the zone, and zero when neither is set', () => {
    expect(balanceFloor({ minBalance: 5000, zoneMinBalance: 1000, creditLimit: 0 })).toBe(5000);
    expect(balanceFloor({ minBalance: 0, zoneMinBalance: 3000, creditLimit: 0 })).toBe(3000);
    expect(balanceFloor({ minBalance: 0, zoneMinBalance: 0, creditLimit: 0 })).toBe(0);
  });

  it('lets a pay-later customer spend down to the credit limit', () => {
    expect(balanceFloor({ minBalance: 5000, zoneMinBalance: 1000, creditLimit: 8000 })).toBe(-8000);
    expect(pauseLine(8000)).toBe(-8000);
    expect(pauseLine(0)).toBe(0);
  });

  it('refuses a debit below the floor and always accepts a credit', () => {
    expect(decidePost({ balance: 100, amount: -60, floor: 0 })).toEqual({ ok: true, balance: 40 });
    expect(decidePost({ balance: 40, amount: -60, floor: 0 })).toEqual({ ok: false });
    expect(decidePost({ balance: 5000, amount: -3000, floor: 3000 })).toEqual({ ok: false });
    expect(decidePost({ balance: 0, amount: -5000, floor: -5000 })).toEqual({ ok: true, balance: -5000 });
    expect(decidePost({ balance: -5000, amount: -1, floor: -5000 })).toEqual({ ok: false });
    expect(decidePost({ balance: 10, amount: 25, floor: 0 })).toEqual({ ok: true, balance: 35 });
    expect(decidePost({ balance: 100, amount: -100, floor: 0 })).toEqual({ ok: true, balance: 0 });
  });
});

describe('pause line', () => {
  it('starts the grace period when the balance crosses down to the line', () => {
    const t0 = 1_000;
    expect(lowSince([], 0)).toBeNull();
    expect(lowSince([{ amount: -100, at: t0 }], 0)).toBe(t0);
    expect(lowSince([{ amount: -40, at: t0 }], 0, 100)).toBeNull();
    expect(lowSince([{ amount: -100, at: t0 }], 0, 100)).toBe(t0);
    expect(
      lowSince(
        [
          { amount: 200, at: t0 },
          { amount: -200, at: t0 + 5 },
        ],
        0,
      ),
    ).toBe(t0 + 5);
    expect(
      lowSince(
        [
          { amount: -100, at: t0 },
          { amount: 150, at: t0 + 5 },
        ],
        0,
      ),
    ).toBeNull();
  });

  it('pauses a pay-later customer at the credit limit, not at zero', () => {
    expect(pauseLine(8_000)).toBe(-8_000);
    expect(lowSince([{ amount: -100, at: 1_000 }], -8_000, 100)).toBeNull();
    expect(shouldPause(lowSince([{ amount: -100, at: 1_000 }], -8_000, 100), 1_000 + DAY, DAY)).toBe(false);
    const since = lowSince([{ amount: -8_000, at: 1_000 }], -8_000, 0);
    expect(since).toBe(1_000);
    expect(shouldPause(since, 1_000 + DAY - 1, DAY)).toBe(false);
    expect(shouldPause(since, 1_000 + DAY, DAY)).toBe(true);
  });

  it('pauses only after the grace period, and a later top-up clears it', () => {
    const since = 1_000;
    expect(shouldPause(since, since + DAY - 1, DAY)).toBe(false);
    expect(shouldPause(since, since + DAY, DAY)).toBe(true);
    expect(shouldPause(null, since + DAY, DAY)).toBe(false);
  });
});

describe('delivery drafts', () => {
  it('charges the planned quantity and credits a short delivery', () => {
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'DELIVERED',
        plannedQty: 2,
        deliveredQty: 1,
        unitPrice: 100,
        netCharged: 0,
      }),
    ).toEqual([
      { amount: -200, type: 'DELIVERY_CHARGE', key: 'delivery:del_1' },
      { amount: 100, type: 'CREDIT', key: 'delivery-short:del_1' },
    ]);
    expect(netCharged([{ amount: -200 }, { amount: 100 }])).toBe(100);
  });

  it('leaves a delivered stop to the invoice for invoice customers', () => {
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'DELIVERED',
        plannedQty: 2,
        deliveredQty: 1,
        unitPrice: 100,
        netCharged: 0,
        onInvoice: true,
      }),
    ).toEqual([]);
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'FAILED',
        plannedQty: 2,
        deliveredQty: 0,
        unitPrice: 100,
        netCharged: 200,
        onInvoice: true,
      }),
    ).toEqual([{ amount: 200, type: 'CREDIT', key: 'delivery-credit:del_1' }]);
  });

  it('charges a full delivery once and credits a miss only after a charge', () => {
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'DELIVERED',
        plannedQty: 2,
        deliveredQty: 2,
        unitPrice: 100,
        netCharged: 0,
      }),
    ).toEqual([{ amount: -200, type: 'DELIVERY_CHARGE', key: 'delivery:del_1' }]);
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'FAILED',
        plannedQty: 2,
        deliveredQty: 0,
        unitPrice: 100,
        netCharged: 0,
      }),
    ).toEqual([]);
    expect(
      deliveryDrafts({
        deliveryId: 'del_1',
        status: 'MISSED',
        plannedQty: 2,
        deliveredQty: 2,
        unitPrice: 100,
        netCharged: 200,
      }),
    ).toEqual([{ amount: 200, type: 'CREDIT', key: 'delivery-credit:del_1' }]);
  });

  it('alerts once when the balance crosses under the threshold', () => {
    expect(crossedBelow(25_000, 15_000, 20_000)).toBe(true);
    expect(crossedBelow(15_000, 10_000, 20_000)).toBe(false);
    expect(crossedBelow(20_000, 19_999, 20_000)).toBe(true);
    expect(crossedBelow(30_000, 20_000, 20_000)).toBe(false);
  });
});
