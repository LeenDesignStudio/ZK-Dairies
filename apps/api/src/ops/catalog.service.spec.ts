import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CatalogService, stockLevel } from './catalog.service.js';

type Deps = ConstructorParameters<typeof CatalogService>;

function harness(used: number) {
  const saved: unknown[] = [];
  const removed: string[] = [];
  const prisma = {
    product: { findUnique: async () => ({ id: 'milk' }) },
    productPrice: {
      upsert: async (args: { create: unknown }) => {
        saved.push(args.create);
        return { id: 'price_1' };
      },
    },
    zone: {
      findUnique: async () => ({ id: 'z1' }),
      delete: async () => {
        removed.push('z1');
        return { id: 'z1' };
      },
    },
    address: { count: async () => used },
    delivery: { count: async () => 0 },
  };
  return { catalog: new CatalogService(prisma as unknown as Deps[0], {} as unknown as Deps[1], {} as unknown as Deps[2]), saved, removed };
}

describe('catalog', () => {
  it('schedules a price only for a later day', async () => {
    const { catalog, saved } = harness(0);
    const now = new Date('2026-12-17T20:00:00.000Z');
    await expect(catalog.schedulePrice('milk', { price: 40_000, effectiveFrom: '2026-12-18' }, 'staff_1', now)).rejects.toThrow('Choose a date after today');
    await catalog.schedulePrice('milk', { price: 40_000, effectiveFrom: '2026-12-19' }, 'staff_1', now);
    expect(saved).toEqual([{ productId: 'milk', price: 40_000, effectiveFrom: new Date('2026-12-19T00:00:00.000Z'), createdBy: 'staff_1' }]);
  });

  it('deletes only a zone nobody has used', async () => {
    const inUse = harness(3);
    await expect(inUse.catalog.deleteZone('z1')).rejects.toBeInstanceOf(ConflictException);
    expect(inUse.removed).toEqual([]);
    const empty = harness(0);
    await empty.catalog.deleteZone('z1');
    expect(empty.removed).toEqual(['z1']);
  });

  it('marks stock at the reorder line as low', () => {
    expect([stockLevel(81, 80), stockLevel(80, 80), stockLevel(0, 20)]).toEqual(['OK', 'LOW', 'OUT']);
  });
});
