import { describe, expect, it } from 'vitest';
import type { PrismaClient } from '@zk/db';
import { readRules, segmentFilter } from './segments.js';

const now = new Date('2026-12-17T08:00:00.000Z');

function prisma(sums: { walletId: string; amount: number }[]): PrismaClient {
  return {
    ledgerEntry: { groupBy: async () => sums.map((row) => ({ walletId: row.walletId, _sum: { amount: row.amount } })) },
    wallet: { findMany: async (input: { where: { id: { in: string[] } } }) => input.where.id.in.map((id) => ({ customerId: `cus_${id}` })) },
  } as unknown as PrismaClient;
}

describe('segments', () => {
  it('reads the older status and language form as lines', () => {
    expect(readRules({ status: 'PAUSED', language: 'UR' })).toEqual([
      { field: 'status', value: 'PAUSED' },
      { field: 'language', value: 'UR' },
    ]);
  });

  it('matches nobody when the stored rule is broken', async () => {
    expect(await segmentFilter(prisma([]), { rules: [{ field: 'age', value: 4 }] }, now)).toEqual({ id: { in: [] } });
    expect(await segmentFilter(prisma([]), null, now)).toEqual({ id: { in: [] } });
  });

  it('needs every line and leaves out closed accounts', async () => {
    const where = await segmentFilter(prisma([]), { rules: [{ field: 'status', value: 'PAUSED' }, { field: 'pausedDays', value: 14 }] }, now);
    const since = new Date('2026-12-03T08:00:00.000Z');
    expect(where).toEqual({
      AND: [
        { status: { not: 'INACTIVE' } },
        { subscriptions: { some: { status: 'PAUSED' } } },
        { subscriptions: { some: { status: 'PAUSED', createdAt: { lte: since }, changes: { none: { createdAt: { gt: since } } } } } },
      ],
    });
  });

  it('counts only charges above the spend line', async () => {
    const where = await segmentFilter(prisma([{ walletId: 'a', amount: -1_000_001 }, { walletId: 'b', amount: -1_000_000 }]), { rules: [{ field: 'spend', value: 1_000_000 }] }, now);
    expect(where).toEqual({ AND: [{ status: { not: 'INACTIVE' } }, { id: { in: ['cus_a'] } }] });
  });
});
