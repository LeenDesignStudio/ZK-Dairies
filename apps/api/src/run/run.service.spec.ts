import { PrismaClient } from '@zk/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MASKED_NUMBER, FakeMaskProvider } from '../providers/fake.js';
import { RunService } from './run.service.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://zk:zk@localhost:5432/zk';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';

const delivery = {
  id: 'del_1',
  riderId: 'rid_1',
  status: 'DELIVERED',
  qty: 1,
  slot: 'MORNING',
  routeId: 'route_1',
  proof: null,
  stop: { id: 'stop_1' },
  route: { loadOut: { id: 'load_1' } },
  subscription: {
    productId: 'milk',
    product: { name: 'Milk', unit: '1L', price: 25000 },
    customer: { id: 'cus_1', name: 'Sara', phone: '+923009990000', language: 'EN' },
    address: { text: 'Street 1', instructions: '', lat: { toString: () => '31.5' }, lng: { toString: () => '74.4' } },
  },
};

describe('rider run', () => {
  const collections: number[] = [];
  const credits: string[] = [];

  beforeEach(() => {
    collections.length = 0;
    credits.length = 0;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  function service(status = 'DELIVERED', closed = false): RunService {
    const row = { ...delivery, status };
    const prisma = {
      rider: { findUnique: async () => ({ id: 'rid_1', name: 'Ali', phone: '+923001110001', active: true }) },
      delivery: {
        findFirst: async () => row,
        findMany: async () => [{ productId: undefined, qty: 2, subscription: { productId: 'milk' } }],
      },
      route: {
        findFirst: async () => ({ id: 'route_1', loadOut: null, deliveries: [] }),
      },
      riderShift: { findFirst: async () => null },
      ledgerEntry: { findUnique: async () => (credits.length > 0 ? { id: 'led_1', createdAt: new Date('2026-12-17T03:00:00Z'), wallet: { balance: 100 } } : null) },
      cashCollection: {
        upsert: async (input: { create: { amount: number } }) => {
          collections.push(input.create.amount);
          return input.create;
        },
        findUnique: async () => ({ amount: 50000 }),
      },
      reconciliationDay: {
        findUnique: async () => (closed ? { id: 'day_1', closedAt: new Date(), expectedAmount: 50000, collectedAmount: 50000 } : null),
      },
      deviceToken: { findMany: async () => [] },
    };
    return new RunService(
      prisma as unknown as PrismaClient,
      { riderId: async () => 'rid_1' } as never,
      { markStop: async () => ({ id: 'stop_1', status: 'DELIVERED' }) } as never,
      { record: async () => ({ ids: ['pay_1'], balance: 0 }) } as never,
      {
        credit: async (input: { idempotencyKey: string }) => {
          credits.push(input.idempotencyKey);
          return { id: 'led_1', balance: 100 };
        },
      } as never,
      { put: async (input: { key: string }) => ({ key: input.key }), signedUrl: async (key: string) => key } as never,
      { send: async () => ({ id: 'sms_1' }) } as never,
      { send: async () => ({ id: 'push_1' }) } as never,
      new FakeMaskProvider(),
      { send: async () => ({ messageId: 'msg_1' }) } as never,
    );
  }

  it('refuses a finished stop, a mismatched load, and a closed handover', async () => {
    const run = service('DELIVERED', true);
    await expect(run.deliver('token', 'del_1', { kind: 'OTP', code: '123456' })).rejects.toThrow('This stop is already finished');
    await expect(run.confirmLoad('token', { routeId: 'route_1', lines: [{ productId: 'milk', qty: 1 }] })).rejects.toThrow(
      'Count does not match the load',
    );
    await expect(run.handover('token', { amount: 100 })).rejects.toThrow('This day is closed');
  });

  it('credits a cash top-up once and dials a masked number', async () => {
    const run = service('OUT', false);
    await expect(run.topUp('token', { customerId: 'cus_1', amount: 50000, key: 'cash-key-1' })).resolves.toMatchObject({
      id: 'led_1',
      receipt: 'RC-LED_1',
      balance: 100,
      repeated: false,
    });
    await expect(run.topUp('token', { customerId: 'cus_1', amount: 50000, key: 'cash-key-1' })).resolves.toMatchObject({
      id: 'led_1',
      repeated: true,
    });
    expect(credits).toEqual(['rider-cash:rid_1:cash-key-1']);
    expect(collections).toEqual([50000]);
    await expect(run.call('token', 'del_1')).resolves.toEqual({ number: MASKED_NUMBER });
    expect(MASKED_NUMBER).not.toBe('+923009990000');
    await expect(run.point('token', { lat: 31.5, lng: 74.4 })).rejects.toThrow('Start the shift first');
  });
});
