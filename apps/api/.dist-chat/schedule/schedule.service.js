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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { earliestChangeDate, parseCutoff } from '../whatsapp/cutoff.js';
import { MAX_WINDOW_DAYS, WINDOW_DAYS, planSchedule, windowDates } from './plan.js';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function iso(value) {
    return value.toISOString().slice(0, 10);
}
function slotOf(value) {
    return value === 'EVENING' ? 'EVENING' : 'MORNING';
}
let ScheduleService = class ScheduleService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async closures(from) {
        const rows = await this.prisma.holiday.findMany({ where: { date: { gte: asDate(from) } }, orderBy: { date: 'asc' } });
        return rows.map((row) => ({ date: iso(row.date), zoneIds: row.zoneIds, slots: row.slots.map(slotOf) }));
    }
    /** Dates on which nothing runs anywhere. */
    async holidays(from = businessDateIso(new Date())) {
        const rows = await this.closures(from);
        return [...new Set(rows.filter((row) => row.zoneIds.length === 0 && row.slots.length === 2).map((row) => row.date))];
    }
    async changeCutoff() {
        const row = await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } });
        return typeof row?.value === 'string' && parseCutoff(row.value) !== null ? row.value : '21:00';
    }
    async windowDays() {
        const value = (await this.prisma.setting.findUnique({ where: { key: 'schedule.windowDays' } }))?.value;
        return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_WINDOW_DAYS ? value : WINDOW_DAYS;
    }
    /** Move scheduled prices into place. Days already delivered keep the price they were delivered at. */
    async applyPrices(today) {
        const due = await this.prisma.productPrice.findMany({
            where: { appliedAt: null, effectiveFrom: { lte: asDate(today) } },
            orderBy: { effectiveFrom: 'asc' },
        });
        for (const row of due) {
            await this.prisma.$transaction(async (tx) => {
                const product = await tx.product.findUniqueOrThrow({ where: { id: row.productId } });
                await tx.delivery.updateMany({
                    where: { unitPrice: null, status: 'DELIVERED', date: { lt: row.effectiveFrom }, subscription: { productId: row.productId } },
                    data: { unitPrice: product.price },
                });
                await tx.product.update({ where: { id: row.productId }, data: { price: row.price } });
                await tx.productPrice.update({ where: { id: row.id }, data: { appliedAt: new Date() } });
            });
        }
        return due.length;
    }
    async generate(now = new Date()) {
        const today = businessDateIso(now);
        const windowDays = await this.windowDays();
        const dates = windowDates(today, windowDays);
        await this.applyPrices(today);
        const [subscriptions, existing, holidays] = await Promise.all([
            this.prisma.subscription.findMany({
                where: { status: { in: ['ACTIVE', 'PAUSED', 'CANCELLED'] } },
                include: { address: { include: { zone: true } }, pauses: true, dayChanges: { where: { date: { gte: asDate(today) } } } },
            }),
            this.prisma.delivery.findMany({
                where: { date: { gte: asDate(dates[0] ?? today), lte: asDate(dates[dates.length - 1] ?? today) } },
            }),
            this.closures(today),
        ]);
        const planned = planSchedule({
            today,
            windowDays,
            frozenBefore: earliestChangeDate(now, await this.changeCutoff()),
            holidays,
            subscriptions: subscriptions.map((subscription) => ({
                id: subscription.id,
                slot: slotOf(subscription.slot),
                qtyPerDay: subscription.qtyPerDay,
                status: subscription.status,
                startDate: iso(subscription.startDate),
                zoneId: subscription.address.zoneId,
                zoneSlots: subscription.address.zone.slots.map(slotOf),
                pauses: subscription.pauses.map((pause) => ({ fromDate: iso(pause.fromDate), toDate: iso(pause.toDate) })),
                days: subscription.days,
                dayQty: new Map(subscription.dayChanges.map((change) => [iso(change.date), change.qty])),
            })),
            existing: existing.map((delivery) => ({
                id: delivery.id,
                subscriptionId: delivery.subscriptionId,
                date: iso(delivery.date),
                slot: slotOf(delivery.slot),
                qty: delivery.qty,
                status: delivery.status,
                zoneId: delivery.zoneId,
                riderId: delivery.riderId,
            })),
        });
        await this.prisma.$transaction(async (tx) => {
            for (const row of planned) {
                const date = asDate(row.date);
                await tx.delivery.upsert({
                    where: {
                        subscriptionId_date_slot: { subscriptionId: row.subscriptionId, date, slot: row.slot },
                    },
                    create: {
                        subscriptionId: row.subscriptionId,
                        date,
                        slot: row.slot,
                        zoneId: row.zoneId,
                        qty: row.qty,
                        status: row.status,
                        riderId: row.riderId,
                    },
                    update: { zoneId: row.zoneId, qty: row.qty, status: row.status },
                });
            }
        });
        return { written: planned.length };
    }
    async setHoliday(date, marked, now = new Date()) {
        if (!DATE.test(date)) {
            throw new BadRequestException('date: invalid');
        }
        if (marked) {
            const existing = await this.prisma.holiday.findFirst({ where: { date: asDate(date), zoneIds: { isEmpty: true } } });
            const slots = ['MORNING', 'EVENING'];
            if (existing) {
                await this.prisma.holiday.update({ where: { id: existing.id }, data: { slots } });
            }
            else {
                await this.prisma.holiday.create({ data: { date: asDate(date), name: 'Holiday', slots } });
            }
        }
        else {
            await this.prisma.holiday.deleteMany({ where: { date: asDate(date) } });
        }
        await this.generate(now);
        return this.holidays(businessDateIso(now));
    }
    async assignRider(id, riderId) {
        const delivery = await this.prisma.delivery.findUnique({ where: { id } });
        if (!delivery) {
            throw new NotFoundException('Delivery not found');
        }
        if (LOCKED.has(delivery.status)) {
            throw new BadRequestException('That delivery can no longer be changed');
        }
        if (riderId !== null) {
            const rider = await this.prisma.rider.findFirst({ where: { id: riderId, active: true } });
            if (!rider) {
                throw new BadRequestException('riderId: unknown');
            }
        }
        const updated = await this.prisma.delivery.update({ where: { id }, data: { riderId } });
        return { id: updated.id, riderId: updated.riderId };
    }
    async view(now = new Date()) {
        const today = businessDateIso(now);
        const dates = windowDates(today, await this.windowDays());
        const [deliveries, holidays, zones, riders] = await Promise.all([
            this.prisma.delivery.findMany({
                where: {
                    date: { gte: asDate(dates[0] ?? today), lte: asDate(dates[dates.length - 1] ?? today) },
                    status: { not: 'SKIPPED' },
                },
                include: {
                    zone: true,
                    rider: true,
                    subscription: { include: { customer: true, address: true, product: true } },
                },
                orderBy: [{ date: 'asc' }, { zoneId: 'asc' }],
            }),
            this.holidays(),
            this.prisma.zone.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
            this.prisma.rider.findMany({
                where: { active: true },
                orderBy: { name: 'asc' },
                include: { zones: { select: { id: true } } },
            }),
        ]);
        const pouches = new Map();
        for (const date of dates) {
            pouches.set(date, 0);
        }
        for (const delivery of deliveries) {
            const date = iso(delivery.date);
            pouches.set(date, (pouches.get(date) ?? 0) + delivery.qty);
        }
        return {
            today,
            holidays,
            days: dates.map((date) => ({ date, pouches: pouches.get(date) ?? 0 })),
            zones,
            riders: riders.map((rider) => ({ id: rider.id, name: rider.name, zoneIds: rider.zones.map((zone) => zone.id) })),
            rows: deliveries.map((delivery) => ({
                id: delivery.id,
                date: iso(delivery.date),
                slot: slotOf(delivery.slot),
                customer: delivery.subscription.customer.name,
                phone: delivery.subscription.customer.phone,
                address: delivery.subscription.address.text,
                zone: delivery.zone.name,
                zoneId: delivery.zoneId,
                qty: delivery.qty,
                unit: delivery.subscription.product.unit,
                riderId: delivery.riderId,
                rider: delivery.rider?.name ?? null,
                status: delivery.status,
            })),
        };
    }
};
ScheduleService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], ScheduleService);
export { ScheduleService };
//# sourceMappingURL=schedule.service.js.map