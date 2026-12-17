import { businessDateIso } from '@zk/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addIsoDays } from '../schedule/plan.js';
import { MeService } from './me.service.js';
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
function harness() {
    const addresses = [
        { id: 'addr_1', customerId: 'cus_1', zoneId: 'zone_1', lat: { toString: () => '31.500000' }, lng: { toString: () => '74.500000' } },
    ];
    const orders = [];
    const ratings = [];
    const family = [];
    const confirms = [];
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
            findFirst: async (args) => addresses.find((row) => row.id === args.where.id && row.customerId === args.where.customerId) ?? null,
            create: async (args) => {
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
            findUnique: async (args) => {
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
            create: async (args) => {
                const row = { id: `ord_${orders.length + 1}`, status: 'PENDING', total: args.data.total };
                orders.push(row);
                return row;
            },
            update: async (args) => {
                const row = orders.find((item) => item.id === args.where.id);
                if (row) {
                    row.status = args.data.status;
                }
                return row;
            },
        },
        subscription: {
            findFirst: async (args) => args.where.customerId === 'cus_1' && args.where.id === 'sub_1'
                ? { id: 'sub_1', status: 'ACTIVE', qtyPerDay: 1, slot: 'MORNING', address: { zoneId: 'zone_1' } }
                : null,
        },
        delivery: {
            findFirst: async (args) => {
                const row = deliveries.find((item) => item.id === args.where.id && item.customerId === args.where.subscription.customerId);
                if (!row) {
                    return null;
                }
                const rating = ratings.find((item) => item.deliveryId === row.id);
                return { ...row, rating: rating ?? null };
            },
        },
        rating: {
            create: async (args) => {
                ratings.push(args.data);
                return args.data;
            },
        },
        familyContact: {
            count: async () => family.length,
            create: async (args) => {
                family.push({ phone: args.data.phone });
                return { id: `fam_${family.length}` };
            },
        },
        ledgerEntry: {
            findMany: async () => [{ createdAt: new Date('2026-12-07T00:00:00.000Z'), type: 'TOPUP', amount: 50_000 }],
        },
        $transaction: async (run) => run(prisma),
    };
    const service = new MeService(prisma, { customerId: async () => 'cus_1', signUpPhone: async () => '+923001110001' }, { hash: async (pin) => pin, verify: async (_hash, pin) => pin === '1234' }, { confirmOrder: async (id) => { confirms.push(id); } }, {}, { generate: async () => { generated += 1; return { written: 1 }; } }, { name: 'fake', put: async () => ({ key: 'k' }), signedUrl: async (key) => key }, { openDay: async (day) => day ?? addIsoDays(businessDateIso(new Date()), 1) });
    return { service, addresses, orders, ratings, confirms, get generated() { return generated; }, family };
}
describe('customer app', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    it('refuses a pin outside the area and saves one inside it', async () => {
        const { service, addresses } = harness();
        await expect(service.addAddress('token', { label: 'Home', text: 'Street 1 DHA', lat: 10, lng: 10 })).rejects.toThrow('That location is outside the delivery area');
        expect(addresses).toHaveLength(1);
        await expect(service.addAddress('token', { label: 'Office', text: 'Street 2 DHA', lat: 31.5, lng: 74.5 })).resolves.toEqual({ id: 'addr_2' });
        expect(addresses).toHaveLength(2);
    });
    it('charges an add-on once when the PIN matches and refuses a wrong PIN', async () => {
        const { service, orders, confirms } = harness();
        const tomorrow = addIsoDays(businessDateIso(new Date()), 1);
        await expect(service.placeOrder('token', { addressId: 'addr_1', date: tomorrow, pin: '0000', lines: [{ productId: 'milk', qty: 2 }] })).rejects.toThrow('PIN is not correct');
        expect(orders).toHaveLength(0);
        await expect(service.placeOrder('token', { addressId: 'addr_1', date: tomorrow, pin: '1234', lines: [{ productId: 'milk', qty: 2 }] })).resolves.toMatchObject({ id: 'ord_1', total: 50_000, status: 'CONFIRMED' });
        expect(confirms).toEqual(['ord_1']);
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
        await expect(service.addFamily('token', { name: 'Me', phone: '03001110001' })).rejects.toThrow('That is already your number');
        for (let index = 0; index < 5; index += 1) {
            await service.addFamily('token', { name: `Kin ${index}`, phone: `0300111001${index}` });
        }
        await expect(service.addFamily('token', { name: 'Extra', phone: '03002220002' })).rejects.toThrow('You can save 5 family contacts');
        expect(family).toHaveLength(5);
    });
    it('writes a statement in paisa and will not open a second account for the same phone', async () => {
        const { service } = harness();
        await expect(service.statement('token')).resolves.toBe('date,type,amount\n2026-12-07T00:00:00.000Z,TOPUP,50000');
        await expect(service.onboard({ signUpToken: 'x'.repeat(20), name: 'Ali', label: 'Home', text: 'Street 1 DHA', lat: 31.5, lng: 74.5 })).rejects.toThrow('This phone already has an account');
    });
});
