import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import {
  aging,
  deliveryLines,
  rangeBounds,
  stockLines,
  ticketLines,
  type ReportName,
  type ReportTable,
} from './metrics.js';

export type TodayReport = {
  date: string;
  delivered: number;
  failed: number;
  missed: number;
  active: number;
  invoiced: number;
  collected: number;
  outstanding: number;
  openTickets: number;
};

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

function sum(table: ReportTable, key: string): number {
  return table.rows.reduce((total, row) => {
    const value = row[key];
    return total + (typeof value === 'number' ? value : 0);
  }, 0);
}

function countNamed(table: ReportTable, metric: string): number {
  const row = table.rows.find((item) => item.metric === metric);
  return typeof row?.count === 'number' ? row.count : 0;
}

function amountNamed(table: ReportTable, metric: string): number {
  const row = table.rows.find((item) => item.metric === metric);
  return typeof row?.amount === 'number' ? row.amount : 0;
}

@Injectable()
export class ReportsService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async today(date: string): Promise<TodayReport> {
    const [deliveries, subscribers, revenue, aged, openTickets] = await Promise.all([
      this.table('deliveries', date, date),
      this.table('subscribers', date, date),
      this.table('revenue', date, date),
      this.table('aging', date, date),
      this.prisma.ticket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);
    return {
      date,
      delivered: sum(deliveries, 'delivered'),
      failed: sum(deliveries, 'failed'),
      missed: sum(deliveries, 'missed'),
      active: countNamed(subscribers, 'active'),
      invoiced: amountNamed(revenue, 'invoiced'),
      collected: amountNamed(revenue, 'collected'),
      outstanding: sum(aged, 'amount'),
      openTickets,
    };
  }

  async table(name: ReportName, from: string, to: string): Promise<ReportTable> {
    const bounds = rangeBounds(from, to);
    if (name === 'deliveries') {
      return this.deliveries(bounds);
    }
    if (name === 'subscribers') {
      return this.subscribers(bounds);
    }
    if (name === 'revenue') {
      return this.revenue(bounds);
    }
    if (name === 'aging') {
      return this.aged(to, bounds.end);
    }
    if (name === 'reconciliation') {
      return this.reconciliation(bounds);
    }
    if (name === 'stock') {
      return this.stock(bounds);
    }
    return this.tickets(bounds);
  }

  private async deliveries(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const [grouped, zones, riders] = await Promise.all([
      this.prisma.delivery.groupBy({
        by: ['zoneId', 'slot', 'riderId', 'status'],
        where: {
          date: { gte: bounds.fromDate, lte: bounds.toDate },
          status: { in: ['DELIVERED', 'FAILED', 'MISSED'] },
        },
        _count: { _all: true },
      }),
      this.prisma.zone.findMany({ select: { id: true, name: true } }),
      this.prisma.rider.findMany({ select: { id: true, name: true } }),
    ]);
    const zoneName = new Map(zones.map((zone) => [zone.id, zone.name]));
    const riderName = new Map(riders.map((rider) => [rider.id, rider.name]));
    const lines = deliveryLines(
      grouped.flatMap((row) => {
        if (row.status !== 'DELIVERED' && row.status !== 'FAILED' && row.status !== 'MISSED') {
          return [];
        }
        return [{
          zone: zoneName.get(row.zoneId) ?? row.zoneId,
          slot: row.slot,
          rider: row.riderId === null ? 'Unassigned' : (riderName.get(row.riderId) ?? 'Unassigned'),
          status: row.status,
          count: row._count._all,
        }];
      }),
    );
    return {
      columns: [
        { key: 'zone', kind: 'text' },
        { key: 'slot', kind: 'text' },
        { key: 'rider', kind: 'text' },
        { key: 'delivered', kind: 'number' },
        { key: 'failed', kind: 'number' },
        { key: 'missed', kind: 'number' },
      ],
      rows: lines,
    };
  }

  private async subscribers(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const [active, paused, created, cancelled] = await Promise.all([
      this.prisma.subscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.subscription.count({ where: { status: 'PAUSED' } }),
      this.prisma.subscription.count({ where: { startDate: { gte: bounds.fromDate, lte: bounds.toDate } } }),
      this.prisma.subscriptionChange.count({
        where: { status: 'CANCELLED', createdAt: { gte: bounds.start, lt: bounds.end } },
      }),
    ]);
    return {
      columns: [
        { key: 'metric', kind: 'text' },
        { key: 'count', kind: 'number' },
      ],
      rows: [
        { metric: 'active', count: active },
        { metric: 'paused', count: paused },
        { metric: 'new', count: created },
        { metric: 'cancelled', count: cancelled },
      ],
    };
  }

  private async revenue(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const [invoiced, collected] = await Promise.all([
      this.prisma.invoice.aggregate({
        where: { status: { in: ['ISSUED', 'PAID'] }, issuedAt: { gte: bounds.start, lt: bounds.end } },
        _sum: { total: true },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'CONFIRMED', createdAt: { gte: bounds.start, lt: bounds.end } },
        _sum: { amount: true },
      }),
    ]);
    return {
      columns: [
        { key: 'metric', kind: 'text' },
        { key: 'amount', kind: 'money' },
      ],
      rows: [
        { metric: 'invoiced', amount: invoiced._sum.total ?? 0 },
        { metric: 'collected', amount: collected._sum.amount ?? 0 },
      ],
    };
  }

  private async aged(to: string, end: Date): Promise<ReportTable> {
    const invoices = await this.prisma.invoice.findMany({
      where: {
        kind: 'INVOICE',
        status: { in: ['ISSUED', 'PAID'] },
        carriedAt: null,
        issuedAt: { not: null, lt: end },
      },
      select: {
        total: true,
        issuedAt: true,
        payments: { where: { status: 'CONFIRMED' }, select: { amount: true } },
      },
    });
    const rows = aging(
      invoices.flatMap((invoice) => {
        if (invoice.issuedAt === null) {
          return [];
        }
        const paid = invoice.payments.reduce((total, payment) => total + payment.amount, 0);
        return [{ days: daysBetween(businessDateIso(invoice.issuedAt), to), remaining: invoice.total - paid }];
      }),
    );
    return {
      columns: [
        { key: 'bucket', kind: 'text' },
        { key: 'count', kind: 'number' },
        { key: 'amount', kind: 'money' },
      ],
      rows,
    };
  }

  private async reconciliation(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const days = await this.prisma.reconciliationDay.findMany({
      where: { date: { gte: bounds.fromDate, lte: bounds.toDate } },
      include: { rider: { select: { name: true } } },
      orderBy: [{ date: 'asc' }, { rider: { name: 'asc' } }],
    });
    return {
      columns: [
        { key: 'date', kind: 'text' },
        { key: 'rider', kind: 'text' },
        { key: 'expected', kind: 'money' },
        { key: 'collected', kind: 'money' },
        { key: 'handed', kind: 'money' },
        { key: 'variance', kind: 'money' },
        { key: 'closed', kind: 'text' },
      ],
      rows: days.map((day) => ({
        date: isoDate(day.date),
        rider: day.rider.name,
        expected: day.expectedAmount,
        collected: day.collectedAmount,
        handed: day.handedAmount,
        variance: day.variance,
        closed: day.closedAt === null ? 'no' : 'yes',
      })),
    };
  }

  private async stock(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const [grouped, products] = await Promise.all([
      this.prisma.stockMovement.groupBy({
        by: ['productId', 'type'],
        where: { date: { gte: bounds.fromDate, lte: bounds.toDate } },
        _sum: { qty: true },
      }),
      this.prisma.product.findMany({ select: { id: true, name: true } }),
    ]);
    const names = new Map(products.map((product) => [product.id, product.name]));
    const lines = stockLines(
      grouped.flatMap((row) => {
        if (row.type !== 'IN' && row.type !== 'OUT_TO_ROUTE' && row.type !== 'RETURN' && row.type !== 'WASTE') {
          return [];
        }
        return [{ product: names.get(row.productId) ?? row.productId, type: row.type, qty: row._sum.qty ?? 0 }];
      }),
    );
    return {
      columns: [
        { key: 'product', kind: 'text' },
        { key: 'received', kind: 'number' },
        { key: 'loaded', kind: 'number' },
        { key: 'returned', kind: 'number' },
        { key: 'waste', kind: 'number' },
      ],
      rows: lines,
    };
  }

  private async tickets(bounds: ReturnType<typeof rangeBounds>): Promise<ReportTable> {
    const [opened, resolved] = await Promise.all([
      this.prisma.ticket.groupBy({
        by: ['category'],
        where: { createdAt: { gte: bounds.start, lt: bounds.end } },
        _count: { _all: true },
      }),
      this.prisma.ticket.findMany({
        where: { status: { in: ['RESOLVED', 'CLOSED'] }, updatedAt: { gte: bounds.start, lt: bounds.end } },
        select: { category: true, createdAt: true, updatedAt: true },
      }),
    ]);
    const lines = ticketLines(
      opened.map((row) => ({ category: row.category, count: row._count._all })),
      resolved.map((row) => ({
        category: row.category,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    );
    return {
      columns: [
        { key: 'category', kind: 'text' },
        { key: 'opened', kind: 'number' },
        { key: 'resolved', kind: 'number' },
        { key: 'hours', kind: 'number' },
      ],
      rows: lines,
    };
  }
}
