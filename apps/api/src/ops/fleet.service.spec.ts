import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { FleetService } from './fleet.service.js';

type Deps = ConstructorParameters<typeof FleetService>;
type Device = { id: string; riderId: string; approved: boolean; approvedAt: Date | null; revokedAt: Date | null; approvedById: string | null };
type Payout = { riderId: string; status: 'OPEN' | 'PAID'; deliveries: number; ratePaisa: number; bonus: number; deductions: number; amount: number; paidBy?: string };

function harness(device: Partial<Device> = {}) {
  const row: Device = { id: 'dev_1', riderId: 'rid_1', approved: false, approvedAt: null, revokedAt: null, approvedById: null, ...device };
  const signedOut: string[] = [];
  const payouts: Payout[] = [];
  const riders = [
    { id: 'rid_1', name: 'Imran', active: true, payoutRatePaisa: 5_500, zones: [] },
    { id: 'rid_2', name: 'Asif', active: true, payoutRatePaisa: 0, zones: [] },
  ];
  const prisma = {
    riderDevice: {
      findUnique: async () => row,
      update: async (args: { data: Partial<Device> }) => Object.assign(row, args.data),
    },
    riderSession: { updateMany: async (args: { where: { riderId: string } }) => signedOut.push(args.where.riderId) },
    rider: { findMany: async () => riders },
    delivery: { groupBy: async () => [{ riderId: 'rid_1', _count: 10 }, { riderId: 'rid_2', _count: 4 }] },
    riderPayout: {
      findMany: async () => payouts,
      updateMany: async (args: { where: { riderId: string }; data: Partial<Payout> }) => {
        const found = payouts.filter((item) => item.riderId === args.where.riderId && item.status === 'OPEN');
        found.forEach((item) => Object.assign(item, args.data));
        return { count: found.length };
      },
      create: async (args: { data: Payout }) => payouts.push({ ...args.data, status: args.data.status ?? 'OPEN' }),
    },
    $transaction: async (work: unknown): Promise<unknown> => (typeof work === 'function' ? (work as (tx: unknown) => Promise<unknown>)(prisma) : Promise.all(work as Promise<unknown>[])),
  };
  return { fleet: new FleetService(prisma as unknown as Deps[0], {} as unknown as Deps[1]), row, signedOut, payouts };
}

describe('rider devices', () => {
  it('signs the rider out when a device is revoked', async () => {
    const { fleet, row, signedOut } = harness({ approved: true, approvedAt: new Date() });
    await expect(fleet.decideDevice('dev_1', { decision: 'revoke' }, 'staff_1')).resolves.toEqual({ id: 'dev_1', state: 'REVOKED' });
    expect(row.approved).toBe(false);
    expect(row.revokedAt).not.toBeNull();
    expect(signedOut).toEqual(['rid_1']);
  });

  it('keeps a rejected device blocked until staff approve it', async () => {
    const { fleet, row } = harness();
    await expect(fleet.decideDevice('dev_1', { decision: 'reject' }, 'staff_1')).resolves.toMatchObject({ state: 'REJECTED' });
    expect(row.approved).toBe(false);
    await expect(fleet.decideDevice('dev_1', { decision: 'revoke' }, 'staff_1')).rejects.toBeInstanceOf(ConflictException);
    await fleet.decideDevice('dev_1', { decision: 'approve' }, 'staff_2');
    expect(row).toMatchObject({ approved: true, approvedById: 'staff_2', revokedAt: null });
  });
});

describe('rider payouts', () => {
  const period = { from: '2026-12-01', to: '2026-12-15' };

  it('pays deliveries at the rate with the bonus and deductions, once', async () => {
    const { fleet, payouts } = harness();
    await expect(fleet.setExtras({ riderId: 'rid_1', ...period, bonus: 20_000, deductions: 5_000 })).resolves.toEqual({ riderId: 'rid_1', total: 70_000 });
    await expect(fleet.pay({ riderIds: ['rid_1'], ...period }, 'staff_1')).resolves.toEqual({ paid: 1, total: 70_000 });
    expect(payouts).toHaveLength(1);
    expect(payouts[0]).toMatchObject({ status: 'PAID', amount: 70_000, paidBy: 'staff_1' });
    await expect(fleet.pay({ riderIds: ['rid_1'], ...period }, 'staff_1')).rejects.toThrow('already paid');
    await expect(fleet.setExtras({ riderId: 'rid_1', ...period, bonus: 0, deductions: 0 })).rejects.toThrow('already paid');
  });

  it('refuses a payout below zero or without a rate', async () => {
    const { fleet } = harness();
    await expect(fleet.setExtras({ riderId: 'rid_1', ...period, bonus: 0, deductions: 60_000 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(fleet.pay({ riderIds: ['rid_2'], ...period }, 'staff_1')).rejects.toThrow('Set a per-delivery rate first');
  });
});
