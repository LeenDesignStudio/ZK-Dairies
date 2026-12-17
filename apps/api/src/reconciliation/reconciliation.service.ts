import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import type { AuthUser } from '../auth/auth-user.js';
import { cashVariance, closeAllowed, closedDayEditable, paysCash, stockGap } from './reconcile.js';

const LOCKED = 'This day is closed';
const EXPLAIN = 'A variance needs a reason and a note';

export type RiderRecon = {
  id: string | null;
  riderId: string;
  name: string;
  zone: string;
  expected: number;
  collected: number;
  handed: number;
  variance: number;
  reason: string;
  note: string;
  closed: boolean;
};

export type DayRecon = {
  date: string;
  stock: { loaded: number; delivered: number; returned: number; damaged: number; gap: number };
  riders: RiderRecon[];
};

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

@Injectable()
export class ReconciliationService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async day(date: string): Promise<DayRecon> {
    const when = asDate(date);
    const [riders, deliveries, collections, rows, movements] = await Promise.all([
      this.prisma.rider.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        include: { zones: { select: { name: true }, orderBy: { name: 'asc' } } },
      }),
      this.prisma.delivery.findMany({
        where: { date: when, status: 'DELIVERED' },
        include: {
          subscription: {
            include: {
              product: true,
              customer: { include: { payments: { where: { status: 'CONFIRMED' }, select: { method: true } } } },
            },
          },
        },
      }),
      this.prisma.cashCollection.findMany({ where: { date: when } }),
      this.prisma.reconciliationDay.findMany({ where: { date: when } }),
      this.prisma.stockMovement.findMany({ where: { date: when, type: { in: ['OUT_TO_ROUTE', 'RETURN', 'WASTE'] } } }),
    ]);
    const loaded = movements.filter((row) => row.type === 'OUT_TO_ROUTE').reduce((sum, row) => sum + row.qty, 0);
    const returned = movements.filter((row) => row.type === 'RETURN').reduce((sum, row) => sum + row.qty, 0);
    const damaged = movements.filter((row) => row.type === 'WASTE').reduce((sum, row) => sum + row.qty, 0);
    const delivered = deliveries.reduce((sum, row) => sum + row.qty, 0);
    return {
      date,
      stock: { loaded, delivered, returned, damaged, gap: stockGap(loaded, delivered, returned) },
      riders: riders.map((rider) => {
        const expected = deliveries
          // The same rule as the rider app: only invoice customers who pay in cash hand money to the rider. Wallet customers have paid already.
          .filter(
            (row) =>
              row.riderId === rider.id &&
              row.subscription.customer.billingMode === 'INVOICE' &&
              paysCash(row.subscription.customer.payments.map((payment) => payment.method)),
          )
          .reduce((sum, row) => sum + row.qty * (row.unitPrice ?? row.subscription.product.price), 0);
        const collected = collections.find((row) => row.riderId === rider.id)?.amount ?? 0;
        const saved = rows.find((row) => row.riderId === rider.id);
        const handed = saved?.handedAmount ?? 0;
        return {
          id: saved?.id ?? null,
          riderId: rider.id,
          name: rider.name,
          zone: rider.zones.map((zone) => zone.name).join(' · '),
          expected,
          collected,
          handed,
          variance: cashVariance(expected, handed),
          reason: saved?.reason ?? '',
          note: saved?.note ?? '',
          closed: saved?.closedAt != null,
        };
      }),
    };
  }

  async close(input: { date: string; riderId: string; handed: number; reason: string; note: string }, user: AuthUser): Promise<RiderRecon> {
    const rider = await this.prisma.rider.findUnique({ where: { id: input.riderId } });
    if (!rider) {
      throw new NotFoundException('Rider not found');
    }
    const existing = await this.prisma.reconciliationDay.findUnique({
      where: { date_riderId: { date: asDate(input.date), riderId: rider.id } },
    });
    if (existing?.closedAt) {
      throw new BadRequestException(LOCKED);
    }
    const board = await this.day(input.date);
    const line = board.riders.find((row) => row.riderId === rider.id);
    const expected = line?.expected ?? 0;
    const collected = line?.collected ?? 0;
    if (!closeAllowed({ expected, collected, handed: input.handed, reason: input.reason, note: input.note })) {
      throw new BadRequestException(EXPLAIN);
    }
    const saved = await this.prisma.reconciliationDay.upsert({
      where: { date_riderId: { date: asDate(input.date), riderId: rider.id } },
      create: {
        date: asDate(input.date),
        riderId: rider.id,
        expectedAmount: expected,
        collectedAmount: collected,
        handedAmount: input.handed,
        variance: cashVariance(expected, input.handed),
        reason: input.reason.trim() || null,
        note: input.note.trim() || null,
        closedById: user.id,
        closedAt: new Date(),
      },
      update: {
        expectedAmount: expected,
        collectedAmount: collected,
        handedAmount: input.handed,
        variance: cashVariance(expected, input.handed),
        reason: input.reason.trim() || null,
        note: input.note.trim() || null,
        closedById: user.id,
        closedAt: new Date(),
      },
    });
    return {
      id: saved.id,
      riderId: rider.id,
      name: rider.name,
      zone: line?.zone ?? '',
      expected,
      collected,
      handed: input.handed,
      variance: cashVariance(expected, input.handed),
      reason: input.reason.trim(),
      note: input.note.trim(),
      closed: true,
    };
  }

  async correct(
    id: string,
    input: { handed: number; reason: string; note: string },
    user: AuthUser,
  ): Promise<RiderRecon> {
    if (!closedDayEditable(user.roles)) {
      throw new ForbiddenException('Only an operations manager can change a closed day');
    }
    if (input.reason.trim().length === 0) {
      throw new BadRequestException('A closed day needs an audit reason');
    }
    const row = await this.prisma.reconciliationDay.findUnique({ where: { id }, include: { rider: true } });
    if (!row || !row.closedAt) {
      throw new NotFoundException('Closed day not found');
    }
    const board = await this.day(row.date.toISOString().slice(0, 10));
    const line = board.riders.find((item) => item.riderId === row.riderId);
    const expected = line?.expected ?? row.expectedAmount;
    const collected = line?.collected ?? row.collectedAmount;
    if (!closeAllowed({ expected, collected, handed: input.handed, reason: input.reason, note: input.note })) {
      throw new BadRequestException(EXPLAIN);
    }
    const saved = await this.prisma.reconciliationDay.update({
      where: { id },
      data: {
        expectedAmount: expected,
        collectedAmount: collected,
        handedAmount: input.handed,
        variance: cashVariance(expected, input.handed),
        reason: input.reason.trim(),
        note: input.note.trim() || null,
      },
    });
    return {
      id: saved.id,
      riderId: row.riderId,
      name: row.rider.name,
      zone: line?.zone ?? '',
      expected,
      collected,
      handed: input.handed,
      variance: cashVariance(expected, input.handed),
      reason: input.reason.trim(),
      note: input.note.trim(),
      closed: true,
    };
  }
}
