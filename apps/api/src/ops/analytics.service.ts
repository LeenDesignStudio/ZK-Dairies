import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { asDay, dayIso, dayStart, spanDays } from '../me/rules.js';
import { deliveredOnTime } from '../reports/metrics.js';
import { addIsoDays } from '../schedule/plan.js';
import { activeAt, churn, percent, stopSeconds, weekly, type PlanHistory, type Week } from './growth.js';

const WEEKS = 7;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;

type Stop = {
  riderId: string | null;
  date: Date;
  slot: string;
  qty: number;
  status: string;
  updatedAt: Date;
  zone: { name: string };
  proof: { createdAt: Date } | null;
  rating: { stars: number } | null;
};

export type Analytics = {
  from: string;
  to: string;
  subscribers: { count: number; change: number | null };
  churn: { percent: number | null; change: number | null };
  pouchesPerDay: number;
  onTime: number | null;
  walletShare: number | null;
  weeks: Week[];
  demand: { zone: string; morning: number; evening: number }[];
  riders: { id: string; name: string; zone: string | null; onTime: number | null; stopSeconds: number | null; rating: number | null; failed: number | null }[];
};

@Injectable()
export class AnalyticsService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async view(query: { from?: string; to?: string }, now = new Date()): Promise<Analytics> {
    const { from, to, days } = range(query, businessDateIso(now));
    const start = dayStart(from);
    const end = dayStart(addIsoDays(to, 1));
    const before = dayStart(addIsoDays(from, -days));
    const [plans, stops, riders, walletShare] = await Promise.all([
      this.plans(),
      this.prisma.delivery.findMany({
        where: { date: { gte: asDay(from), lte: asDay(to) }, status: { in: ['DELIVERED', 'FAILED', 'MISSED'] } },
        select: {
          riderId: true, date: true, slot: true, qty: true, status: true, updatedAt: true,
          zone: { select: { name: true } }, proof: { select: { createdAt: true } }, rating: { select: { stars: true } },
        },
      }),
      this.prisma.rider.findMany({ orderBy: { name: 'asc' }, include: { zones: { select: { name: true }, orderBy: { name: 'asc' }, take: 1 } } }),
      this.walletShare(start, end),
    ]);
    const current = activeAt(plans, end).size;
    const earlier = activeAt(plans, start).size;
    const rate = churn(plans, start, end);
    const lastRate = churn(plans, before, start);
    const delivered = stops.filter((stop) => stop.status === 'DELIVERED');
    return {
      from,
      to,
      subscribers: { count: current, change: earlier === 0 ? null : percent(current - earlier, earlier) },
      churn: { percent: rate, change: rate === null || lastRate === null ? null : Math.round((rate - lastRate) * 10) / 10 },
      pouchesPerDay: Math.round(delivered.reduce((sum, stop) => sum + stop.qty, 0) / days),
      onTime: onTimeRate(delivered),
      walletShare,
      weeks: weekly(plans, to, WEEKS, businessDateIso),
      demand: demand(delivered, days),
      riders: riderRows(riders, stops),
    };
  }

  private async plans(): Promise<PlanHistory[]> {
    const rows = await this.prisma.subscription.findMany({
      select: { customerId: true, createdAt: true, status: true, changes: { select: { status: true, createdAt: true } } },
    });
    return rows.map((row) => ({ ...row, changes: row.changes.map((change) => ({ status: change.status, at: change.createdAt })) }));
  }

  private async walletShare(start: Date, end: Date): Promise<number | null> {
    const range = { gte: start, lt: end };
    const [topUps, payments] = await Promise.all([
      this.prisma.ledgerEntry.aggregate({ where: { type: 'TOPUP', createdAt: range }, _sum: { amount: true } }),
      this.prisma.payment.aggregate({ where: { status: 'CONFIRMED', createdAt: range }, _sum: { amount: true } }),
    ]);
    const wallet = topUps._sum.amount ?? 0;
    const total = wallet + (payments._sum.amount ?? 0);
    return total === 0 ? null : percent(wallet, total);
  }
}

function range(query: { from?: string; to?: string }, today: string): { from: string; to: string; days: number } {
  const to = query.to ?? today;
  const from = query.from ?? addIsoDays(/^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today, 1 - DEFAULT_DAYS);
  const span = spanDays(from, to);
  if (span === null || span < 0 || span >= MAX_DAYS) {
    throw new BadRequestException('Choose a start and end date within one year');
  }
  return { from, to, days: span + 1 };
}

function finishedAt(stop: Stop): Date {
  return stop.proof?.createdAt ?? stop.updatedAt;
}

function onTimeRate(stops: readonly Stop[]): number | null {
  if (stops.length === 0) {
    return null;
  }
  return percent(stops.filter((stop) => deliveredOnTime(stop.slot, finishedAt(stop).toISOString(), dayIso(stop.date))).length, stops.length);
}

/** Average pouches a day by zone, so a long range and a short one compare. */
function demand(stops: readonly Stop[], days: number): Analytics['demand'] {
  const zones = new Map<string, { morning: number; evening: number }>();
  for (const stop of stops) {
    const line = zones.get(stop.zone.name) ?? { morning: 0, evening: 0 };
    line[stop.slot === 'EVENING' ? 'evening' : 'morning'] += stop.qty;
    zones.set(stop.zone.name, line);
  }
  return [...zones]
    .map(([zone, line]) => ({ zone, morning: Math.round(line.morning / days), evening: Math.round(line.evening / days) }))
    .sort((left, right) => right.morning + right.evening - left.morning - left.evening);
}

function riderRows(riders: readonly { id: string; name: string; zones: { name: string }[] }[], stops: readonly Stop[]): Analytics['riders'] {
  const seconds = stopSeconds(
    stops.flatMap((stop) =>
      stop.riderId && stop.status === 'DELIVERED' && stop.proof ? [{ riderId: stop.riderId, date: dayIso(stop.date), at: stop.proof.createdAt.getTime() }] : [],
    ),
  );
  return riders.flatMap((rider) => {
    const own = stops.filter((stop) => stop.riderId === rider.id);
    if (own.length === 0) {
      return [];
    }
    const stars = own.flatMap((stop) => stop.rating?.stars ?? []);
    return [{
      id: rider.id,
      name: rider.name,
      zone: rider.zones[0]?.name ?? null,
      onTime: onTimeRate(own.filter((stop) => stop.status === 'DELIVERED')),
      stopSeconds: seconds.get(rider.id) ?? null,
      rating: stars.length === 0 ? null : Math.round((stars.reduce((sum, value) => sum + value, 0) / stars.length) * 10) / 10,
      failed: percent(own.filter((stop) => stop.status !== 'DELIVERED').length, own.length),
    }];
  });
}
