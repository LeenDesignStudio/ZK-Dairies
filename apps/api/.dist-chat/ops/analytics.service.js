var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { asDay, dayIso, dayStart, spanDays } from '../me/rules.js';
import { deliveredOnTime } from '../reports/metrics.js';
import { addIsoDays } from '../schedule/plan.js';
import { activeAt, churn, percent, stopSeconds, weekly } from './growth.js';
const WEEKS = 7;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;
let AnalyticsService = class AnalyticsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async view(query, now = new Date()) {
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
    async plans() {
        const rows = await this.prisma.subscription.findMany({
            select: { customerId: true, createdAt: true, status: true, changes: { select: { status: true, createdAt: true } } },
        });
        return rows.map((row) => ({ ...row, changes: row.changes.map((change) => ({ status: change.status, at: change.createdAt })) }));
    }
    async walletShare(start, end) {
        const range = { gte: start, lt: end };
        const [topUps, payments] = await Promise.all([
            this.prisma.ledgerEntry.aggregate({ where: { type: 'TOPUP', createdAt: range }, _sum: { amount: true } }),
            this.prisma.payment.aggregate({ where: { status: 'CONFIRMED', createdAt: range }, _sum: { amount: true } }),
        ]);
        const wallet = topUps._sum.amount ?? 0;
        const total = wallet + (payments._sum.amount ?? 0);
        return total === 0 ? null : percent(wallet, total);
    }
};
AnalyticsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], AnalyticsService);
export { AnalyticsService };
function range(query, today) {
    const to = query.to ?? today;
    const from = query.from ?? addIsoDays(/^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today, 1 - DEFAULT_DAYS);
    const span = spanDays(from, to);
    if (span === null || span < 0 || span >= MAX_DAYS) {
        throw new BadRequestException('Choose a start and end date within one year');
    }
    return { from, to, days: span + 1 };
}
function finishedAt(stop) {
    return stop.proof?.createdAt ?? stop.updatedAt;
}
function onTimeRate(stops) {
    if (stops.length === 0) {
        return null;
    }
    return percent(stops.filter((stop) => deliveredOnTime(stop.slot, finishedAt(stop).toISOString(), dayIso(stop.date))).length, stops.length);
}
/** Average pouches a day by zone, so a long range and a short one compare. */
function demand(stops, days) {
    const zones = new Map();
    for (const stop of stops) {
        const line = zones.get(stop.zone.name) ?? { morning: 0, evening: 0 };
        line[stop.slot === 'EVENING' ? 'evening' : 'morning'] += stop.qty;
        zones.set(stop.zone.name, line);
    }
    return [...zones]
        .map(([zone, line]) => ({ zone, morning: Math.round(line.morning / days), evening: Math.round(line.evening / days) }))
        .sort((left, right) => right.morning + right.evening - left.morning - left.evening);
}
function riderRows(riders, stops) {
    const seconds = stopSeconds(stops.flatMap((stop) => stop.riderId && stop.status === 'DELIVERED' && stop.proof ? [{ riderId: stop.riderId, date: dayIso(stop.date), at: stop.proof.createdAt.getTime() }] : []));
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
//# sourceMappingURL=analytics.service.js.map