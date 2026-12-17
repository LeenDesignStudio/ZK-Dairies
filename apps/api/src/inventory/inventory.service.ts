import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { mondayOf, qtyBetween, stockOnHand, temperatureAlert } from './balance.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MIN = 0;
const DEFAULT_MAX = 4;
const DEFAULT_EXPIRY_DAYS = 3;

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function jsonNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function karachiDay(iso: string): { start: Date; end: Date } {
  const start = new Date(`${iso}T00:00:00+05:00`);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

export function parseInventoryDate(value: string | undefined, now = new Date()): string {
  if (value === undefined || value.length === 0) {
    return businessDateIso(now);
  }
  if (!DATE.test(value)) {
    throw new BadRequestException('date: invalid');
  }
  return value;
}

type InventoryBoard = {
  date: string;
  range: { min: number; max: number };
  expiryDays: number;
  wasteWeek: number;
  products: {
    id: string;
    name: string;
    unit: string;
    received: number;
    loadOut: number;
    returned: number;
    waste: number;
    onHand: number;
    loadOutToday: number;
  }[];
  batches: {
    id: string;
    name: string;
    unit: string;
    qty: number;
    received: string;
    receivedAt: string | null;
    expiry: string;
    source: string;
    expired: boolean;
  }[];
  readings: { id: string; temperature: string; location: string; recordedAt: string; by: string; alert: boolean }[];
  alerts: { id: string; temperature: string; location: string; recordedAt: string }[];
  movements: { id: string; type: string; qty: number; at: string; batchId: string | null; product: string; unit: string; note: string | null; by: string | null }[];
};

@Injectable()
export class InventoryService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async board(date: string): Promise<InventoryBoard> {
    const settings = await this.prisma.setting.findMany({
      where: { key: { in: ['coldchain.min', 'coldchain.max', 'inventory.expiryDays'] } },
    });
    const setting = (key: string, fallback: number) => jsonNumber(settings.find((row) => row.key === key)?.value, fallback);
    const min = setting('coldchain.min', DEFAULT_MIN);
    const max = setting('coldchain.max', DEFAULT_MAX);
    const expiryDays = setting('inventory.expiryDays', DEFAULT_EXPIRY_DAYS);
    const day = karachiDay(date);
    const [products, movements, batches, logs] = await Promise.all([
      this.prisma.product.findMany({ where: { active: true }, orderBy: [{ name: 'asc' }, { unit: 'asc' }] }),
      this.prisma.stockMovement.findMany({
        where: { date: { lte: asDate(date) } },
        include: { product: true, byUser: { select: { name: true } } },
      }),
      this.prisma.inventoryBatch.findMany({
        where: { date: { lte: asDate(date) } },
        include: { product: true },
        orderBy: { expiry: 'asc' },
      }),
      this.prisma.coldChainLog.findMany({
        where: { recordedAt: { gte: day.start, lt: day.end } },
        orderBy: { recordedAt: 'desc' },
        include: { recordedBy: { select: { name: true } } },
      }),
    ]);
    const totals = new Map(
      stockOnHand(
        movements.map((movement) => ({
          productId: movement.productId,
          name: movement.product.name,
          unit: movement.product.unit,
          type: movement.type,
          qty: movement.qty,
          date: isoDate(movement.date),
        })),
        date,
      ).map((row) => [row.productId, row]),
    );
    const receivedAt = new Map<string, string>();
    for (const movement of movements) {
      if (movement.type === 'IN' && movement.batchId) {
        receivedAt.set(movement.batchId, movement.createdAt.toISOString());
      }
    }
    const stockRows = movements.map((movement) => ({
      type: movement.type,
      qty: movement.qty,
      date: isoDate(movement.date),
    }));
    const readings = logs.map((log) => ({
      id: log.id,
      temperature: log.temperature.toString(),
      location: log.location ?? '',
      recordedAt: log.recordedAt.toISOString(),
      by: log.recordedBy.name,
      alert: temperatureAlert(Number(log.temperature.toString()), min, max),
    }));
    return {
      date,
      range: { min, max },
      expiryDays,
      wasteWeek: qtyBetween(stockRows, 'WASTE', mondayOf(date), date),
      products: products.map((product) => {
        const total = totals.get(product.id);
        return {
          id: product.id,
          name: product.name,
          unit: product.unit,
          received: total?.received ?? 0,
          loadOut: total?.loadOut ?? 0,
          returned: total?.returned ?? 0,
          waste: total?.waste ?? 0,
          onHand: total?.onHand ?? 0,
          loadOutToday: total?.loadOutOnDate ?? 0,
        };
      }),
      batches: batches
        .map((batch) => ({
          id: batch.id,
          name: batch.product.name,
          unit: batch.product.unit,
          qty: batch.qtyIn,
          received: isoDate(batch.date),
          receivedAt: receivedAt.get(batch.id) ?? null,
          expiry: isoDate(batch.expiry),
          source: batch.source,
          expired: isoDate(batch.expiry) < date,
        }))
        .sort((left, right) => right.received.localeCompare(left.received) || left.expiry.localeCompare(right.expiry)),
      readings,
      alerts: readings
        .filter((log) => log.alert)
        .map((log) => ({
          id: log.id,
          temperature: log.temperature,
          location: log.location,
          recordedAt: log.recordedAt,
        })),
      movements: movements
        .filter((movement) => isoDate(movement.date) === date)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .map((movement) => ({
          id: movement.id,
          type: movement.type,
          qty: movement.qty,
          at: movement.createdAt.toISOString(),
          batchId: movement.batchId,
          product: movement.product.name,
          unit: movement.product.unit,
          note: movement.note,
          by: movement.byUser?.name ?? null,
        })),
    };
  }

  async receive(input: { date: string; productId: string; qty: number; expiry: string; source: string }, userId?: string): Promise<{ id: string }> {
    if (input.expiry < input.date) {
      throw new BadRequestException('expiry: before the receive date');
    }
    await this.product(input.productId);
    const batch = await this.prisma.inventoryBatch.create({
      data: {
        date: asDate(input.date),
        productId: input.productId,
        qtyIn: input.qty,
        expiry: asDate(input.expiry),
        source: input.source,
      },
    });
    await this.prisma.stockMovement.create({
      data: { type: 'IN', productId: input.productId, batchId: batch.id, qty: input.qty, date: asDate(input.date), note: input.source, byUserId: userId ?? null },
    });
    return { id: batch.id };
  }

  async move(
    input: { type: 'RETURN' | 'WASTE'; productId: string; qty: number; date: string; batchId?: string; note?: string },
    userId?: string,
  ): Promise<{ id: string }> {
    await this.product(input.productId);
    if (input.batchId) {
      const batch = await this.prisma.inventoryBatch.findUnique({ where: { id: input.batchId } });
      if (!batch || batch.productId !== input.productId) {
        throw new BadRequestException('batchId: unknown');
      }
    }
    if (input.type === 'WASTE') {
      const rows = await this.prisma.stockMovement.findMany({
        where: { productId: input.productId, date: { lte: asDate(input.date) } },
        select: { type: true, qty: true, date: true },
      });
      const onHand =
        stockOnHand(
          rows.map((row) => ({ productId: input.productId, name: '', unit: '', type: row.type, qty: row.qty, date: isoDate(row.date) })),
          input.date,
        )[0]?.onHand ?? 0;
      if (input.qty > onHand) {
        throw new BadRequestException(`Only ${Math.max(0, onHand)} on hand to write off`);
      }
    }
    const movement = await this.prisma.stockMovement.create({
      data: {
        type: input.type,
        productId: input.productId,
        batchId: input.batchId,
        qty: input.qty,
        date: asDate(input.date),
        note: input.note || null,
        byUserId: userId ?? null,
      },
    });
    return { id: movement.id };
  }

  async temperature(
    input: { temperature: string; location: string; recordedAt?: string; batchId?: string },
    userId: string,
  ): Promise<{ id: string; alert: boolean }> {
    if (input.batchId) {
      const batch = await this.prisma.inventoryBatch.findUnique({ where: { id: input.batchId } });
      if (!batch) {
        throw new BadRequestException('batchId: unknown');
      }
    }
    const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
    if (Number.isNaN(recordedAt.getTime())) {
      throw new BadRequestException('recordedAt: invalid');
    }
    const log = await this.prisma.coldChainLog.create({
      data: {
        temperature: input.temperature,
        location: input.location,
        recordedAt,
        recordedById: userId,
        batchId: input.batchId,
      },
    });
    const settings = await this.prisma.setting.findMany({ where: { key: { in: ['coldchain.min', 'coldchain.max'] } } });
    const min = jsonNumber(settings.find((row) => row.key === 'coldchain.min')?.value, DEFAULT_MIN);
    const max = jsonNumber(settings.find((row) => row.key === 'coldchain.max')?.value, DEFAULT_MAX);
    return { id: log.id, alert: temperatureAlert(Number(input.temperature), min, max) };
  }

  private async product(id: string): Promise<void> {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new BadRequestException('productId: unknown');
    }
  }
}
