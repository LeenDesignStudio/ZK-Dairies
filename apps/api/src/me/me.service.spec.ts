import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Passwords } from '../auth/passwords.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import type { StorageProvider } from '../providers/types.js';
import { addIsoDays } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { TopUpService } from '../topups/topup.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { MeService } from './me.service.js';
import type { PlansService } from './plans.service.js';

const box = {
  type: 'Polygon',
  coordinates: [
    [
      [74, 31],
      [75, 31],
      [75, 32],
      [74, 32],
      [74, 31],
    ],
  ],
};

function harness(planned = true): {
  service: MeService;
  addresses: { id: string; customerId: string }[];
  orders: { id: string; status: string; total: number }[];
  ratings: { stars: number }[];
  confirms: string[];
  generated: number;
  family: { phone: string }[];
} {
  const addresses: { id: string; customerId: string; zoneId: string; lat: { toString(): string }; lng: { toString(): string } }[] = [
    { id: 'addr_1', customerId: 'cus_1', zoneId: 'zone_1', lat: { toString: () => '31.500000' }, lng: { toString: () => '74.500000' } },
  ];
  const orders: { id: string; status: string; total: number }[] = [];
  const ratings: { deliveryId: string; stars: number }[] = [];
  const family: { phone: string }[] = [];
  const confirms: string[] = [];
  let generated = 0;
  const deliveries = [
    { id: 'del_mine', customerId: 'cus_1', status: 'DELIVERED', ratingId: '' },
    { id: 'del_other', customerId: 'cus_2', status: 'DELIVERED', ratingId: '' },
  ];
  const zone = { id: 'zone_1', name: 'DHA', active: true, slots: ['MORNING', 'EVENING'], polygon: box };
  const prisma = {
    zone: {
      findMany: async () => [zone],
      findUnique: async () => zone,
    },
    address: {
      count: async () => addresses.length,
      findFirst: async (args: { where: { id: string; customerId: string } }) =>
        addresses.find((row) => row.id === args.where.id && row.customerId === args.where.customerId) ?? null,
      create: async (args: { data: { customerId: string } }) => {
        const row = {
          id: `addr_${addresses.length + 1}`,
          customerId: args.data.customerId,
          zoneId: 'zone_1',
          lat: { toString: () => '31.500000' },
          lng: { toString: () => '74.500000' },
        };
        addresses.push(row);
        return row;
      },
    },
    customer: {
      findUnique: async (args: { where: { id: string }; select?: { pinHash: boolean } }) => {
        if (args.select?.pinHash) {
          return { pinHash: 'hashed' };
        }
        return { id: 'cus_1', phone: '+923001110001', pinHash: 'hashed' };
      },
      create: async () => {
        throw { code: 'P2002' };
      },
    },
    wallet: { findUnique: async () => ({ id: 'wal_1', customerId: 'cus_1' }) },
    product: { findFirst: async () => ({ id: 'milk', price: 25_000, active: true }) },
    order: {
      create: async (args: { data: { total: number } }) => {
        const row = { id: `ord_${orders.length + 1}`, status: 'PENDING', total: args.data.total };
        orders.push(row);
        return row;
      },
      update: async (args: { where: { id: string }; data: { status: string } }) => {
        const row = orders.find((item) => item.id === args.where.id);
        if (row) {
          row.status = args.data.status;
        }
        return row;
      },
    },
    subscription: {
      findFirst: async (args: { where: { id: string; customerId: string } }) =>
        args.where.customerId === 'cus_1' && args.where.id === 'sub_1'
          ? { id: 'sub_1', status: 'ACTIVE', qtyPerDay: 1, slot: 'MORNING', address: { zoneId: 'zone_1' } }
          : null,
    },
    delivery: {
      findFirst: async (args: { where: { id?: string; date?: Date; subscription: { customerId: string; addressId?: string } } }) => {
        if (args.where.date) {
          return args.where.subscription.addressId === 'addr_1' && planned ? { id: 'del_planned' } : null;
        }
        const row = deliveries.find(
          (item) => item.id === args.where.id && item.customerId === args.where.subscription.customerId,
        );
        if (!row) {
          return null;
        }
        const rating = ratings.find((item) => item.deliveryId === row.id);
        return { ...row, rating: rating ?? null };
      },
    },
    rating: {
      create: async (args: { data: { deliveryId: string; stars: number } }) => {
        ratings.push(args.data);
        return args.data;
      },
    },
    familyContact: {
      count: async () => family.length,
      create: async (args: { data: { phone: string } }) => {
        family.push({ phone: args.data.phone });
        return { id: `fam_${family.length}` };
      },
    },
    ledgerEntry: {
      findMany: async () => [{ createdAt: new Date('2026-12-07T00:00:00.000Z'), type: 'TOPUP', amount: 50_000 }],
    },
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(prisma),
  };
  const service = new MeService(
    prisma as unknown as PrismaClient,
    { customerId: async () => 'cus_1', signUpPhone: async () => '+923001110001' } as unknown as CustomerAuthService,
    { hash: async (pin: string) => pin, verify: async (_hash: string, pin: string) => pin === '1234' } as Passwords,
    { confirmOrder: async (id: string) => { confirms.push(id); } } as unknown as WalletService,
    {} as TopUpService,
    { generate: async () => { generated += 1; return { written: 1 }; } } as unknown as ScheduleService,
    { name: 'fake', put: async () => ({ key: 'k' }), signedUrl: async (key: string) => key } as StorageProvider,
    { openDay: async (day?: string) => day ?? addIsoDays(businessDateIso(new Date()), 1) } as PlansService,
  );
  return { service, addresses, orders, ratings, confirms, get generated() { return generated; }, family };
}

describe('customer app', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('refuses a pin outside the area and saves one inside it', async () => {
    const { service, addresses } = harness();
    await expect(
      service.addAddress('token', { label: 'Home', text: 'Street 1 DHA', lat: 10, lng: 10 }),
    ).rejects.toThrow('That location is outside the delivery area');
    expect(addresses).toHaveLength(1);
    await expect(
      service.addAddress('token', { label: 'Office', text: 'Street 2 DHA', lat: 31.5, lng: 74.5 }),
    ).resolves.toEqual({ id: 'addr_2' });
    expect(addresses).toHaveLength(2);
  });

  it('charges an add-on once when the PIN matches and refuses a wrong PIN', async () => {
    const { service, orders, confirms } = harness();
    const tomorrow = addIsoDays(businessDateIso(new Date()), 1);
    await expect(
      service.placeOrder('token', { addressId: 'addr_1', date: tomorrow, pin: '0000', lines: [{ productId: 'milk', qty: 2 }] }),
    ).rejects.toThrow('PIN is not correct');
    expect(orders).toHaveLength(0);
    await expect(
      service.placeOrder('token', { addressId: 'addr_1', date: tomorrow, pin: '1234', lines: [{ productId: 'milk', qty: 2 }] }),
    ).resolves.toMatchObject({ id: 'ord_1', total: 50_000, status: 'CONFIRMED' });
    expect(confirms).toEqual(['ord_1']);
  });

  it('does not charge for an add-on that no delivery can carry', async () => {
    const { service, orders, confirms } = harness(false);
    const tomorrow = addIsoDays(businessDateIso(new Date()), 1);
    await expect(
      service.placeOrder('token', { addressId: 'addr_1', date: tomorrow, pin: '1234', lines: [{ productId: 'milk', qty: 1 }] }),
    ).rejects.toThrow('No delivery is planned there on that day');
    expect(orders).toHaveLength(0);
    expect(confirms).toEqual([]);
  });

  it('rates only the customer’s own delivered stop, and keeps the first rating', async () => {
    const { service, ratings } = harness();
    await expect(service.rate('token', 'del_other', { stars: 5 })).rejects.toThrow('Not found');
    await expect(service.rate('token', 'del_mine', { stars: 4, comment: 'Cold' })).resolves.toEqual({ stars: 4 });
    await expect(service.rate('token', 'del_mine', { stars: 1 })).resolves.toEqual({ stars: 4 });
    expect(ratings).toHaveLength(1);
  });

  it('limits family contacts', async () => {
    const { service, family } = harness();
    await expect(service.addFamily('token', { name: 'Me', phone: '03001110001' })).rejects.toThrow(
      'That is already your number',
    );
    for (let index = 0; index < 5; index += 1) {
      await service.addFamily('token', { name: `Kin ${index}`, phone: `0300111001${index}` });
    }
    await expect(service.addFamily('token', { name: 'Extra', phone: '03002220002' })).rejects.toThrow(
      'You can save 5 family contacts',
    );
    expect(family).toHaveLength(5);
  });

  it('writes a statement in paisa and will not open a second account for the same phone', async () => {
    const { service } = harness();
    await expect(service.statement('token')).resolves.toBe('date,type,amount\n2026-12-07T00:00:00.000Z,TOPUP,50000');
    await expect(
      service.onboard({ signUpToken: 'x'.repeat(20), name: 'Ali', label: 'Home', text: 'Street 1 DHA', lat: 31.5, lng: 74.5 }),
    ).rejects.toThrow('This phone already has an account');
  });
});
