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
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { customerPhone } from '../customer-auth/otp.js';
import { asDay, dayStart } from '../me/rules.js';
import { NotifyService } from '../notify/notify.service.js';
import { parseBody } from '../parse.js';
import { slotSettings } from '../schedule/closures.js';
import { zoneForPoint } from '../whatsapp/zone.js';
import { staffNames } from './people.js';
import { payPeriod, payoutTotal } from './payout.js';
import { lateMinutes } from './rules.js';
const slotsSchema = z.array(z.enum(['MORNING', 'EVENING'])).min(1).max(2);
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const paisa = z.number().int().min(0).max(100_000_000);
const riderFields = {
    name: z.string().trim().min(1).max(80),
    phone: z.string().trim().min(8).max(20),
    zoneIds: z.array(z.string().min(1)).max(20),
    slots: slotsSchema,
};
const riderSchema = z.object({ ...riderFields, zoneIds: riderFields.zoneIds.optional(), slots: slotsSchema.optional() });
const riderPatchSchema = z.object({ ...riderFields, active: z.boolean(), ratePaisa: paisa }).partial();
const deviceSchema = z.object({ decision: z.enum(['approve', 'reject', 'revoke']) });
const periodSchema = z.object({ from: dateField, to: dateField }).refine((value) => value.from <= value.to, 'The end date is before the start date');
const extrasSchema = z.object({ riderId: z.string().min(1), from: dateField, to: dateField, bonus: paisa, deductions: paisa });
const paySchema = z.object({ riderIds: z.array(z.string().min(1)).min(1).max(200), from: dateField, to: dateField });
let FleetService = class FleetService {
    prisma;
    notify;
    constructor(prisma, notify) {
        this.prisma = prisma;
        this.notify = notify;
    }
    async live(now = new Date()) {
        const day = businessDateIso(now);
        const today = asDay(day);
        const [riders, told, hours] = await Promise.all([
            this.prisma.rider.findMany({
                where: { active: true, shifts: { some: { endedAt: null } } },
                include: {
                    locations: { orderBy: { recordedAt: 'desc' }, take: 1 },
                    deliveries: { where: { date: today }, select: { status: true, slot: true, subscription: { select: { customerId: true } } } },
                    zones: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
                    cashCollections: { where: { date: today }, select: { amount: true } },
                },
                orderBy: { name: 'asc' },
            }),
            this.toldToday(day),
            slotSettings(this.prisma),
        ]);
        return riders.map((rider) => {
            const point = rider.locations[0];
            const open = rider.deliveries.filter((row) => row.status === 'OUT' || row.status === 'SCHEDULED');
            const late = lateMinutes(open.map((row) => row.slot), now, hours);
            return {
                id: rider.id,
                name: rider.name,
                zones: rider.zones,
                cashPaisa: rider.cashCollections.reduce((sum, row) => sum + row.amount, 0),
                lat: point ? point.lat.toString() : null,
                lng: point ? point.lng.toString() : null,
                at: point ? point.recordedAt.toISOString() : null,
                delivered: rider.deliveries.filter((row) => row.status === 'DELIVERED').length,
                failed: rider.deliveries.filter((row) => row.status === 'FAILED').length,
                open: open.length,
                lateMinutes: late,
                customersTold: late !== null && open.some((row) => told.has(row.subscription.customerId)),
            };
        });
    }
    /** Tell everyone still waiting on a late rider. Each customer hears about it once a day. */
    async tellDelay(id, now = new Date()) {
        const day = businessDateIso(now);
        const open = await this.prisma.delivery.findMany({
            where: { riderId: id, date: asDay(day), status: { in: ['OUT', 'SCHEDULED'] } },
            select: { slot: true, subscription: { select: { customerId: true } } },
        });
        const hours = await slotSettings(this.prisma);
        if (lateMinutes(open.map((row) => row.slot), now, hours) === null) {
            throw new BadRequestException('This rider is on time');
        }
        const told = await this.toldToday(day);
        const late = open.filter((row) => lateMinutes([row.slot], now, hours) !== null).map((row) => row.subscription.customerId);
        const waiting = [...new Set(late)].filter((customerId) => !told.has(customerId));
        for (const customerId of waiting) {
            await this.notify.sendEvent({ customerId, event: 'DELAY', now });
        }
        return { id, told: waiting.length };
    }
    async toldToday(day) {
        const rows = await this.prisma.notification.findMany({
            where: { event: 'DELAY', createdAt: { gte: dayStart(day) } },
            select: { customerId: true },
        });
        return new Set(rows.flatMap((row) => row.customerId ?? []));
    }
    async riders(now = new Date()) {
        const rows = await this.prisma.rider.findMany({
            orderBy: [{ active: 'desc' }, { name: 'asc' }],
            include: {
                zones: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
                shifts: { where: { endedAt: null }, take: 1, select: { id: true } },
                deliveries: { where: { date: asDay(businessDateIso(now)), status: { not: 'SKIPPED' } }, select: { slot: true } },
            },
        });
        return rows.map((rider) => {
            const slots = new Set(rider.deliveries.map((delivery) => delivery.slot));
            return {
                id: rider.id,
                name: rider.name,
                phone: rider.phone,
                active: rider.active,
                zones: rider.zones.map((zone) => zone.name),
                zoneIds: rider.zones.map((zone) => zone.id),
                slots: rider.slots,
                ratePaisa: rider.payoutRatePaisa,
                today: { stops: rider.deliveries.length, slot: slots.size === 1 ? ([...slots][0] ?? null) : slots.size === 2 ? 'BOTH' : null },
                state: !rider.active ? 'INACTIVE' : rider.shifts.length > 0 ? 'ON_RUN' : 'OFF_DUTY',
            };
        });
    }
    async addRider(body) {
        const input = parseBody(riderSchema, body);
        return this.saving(() => this.prisma.rider.create({
            data: {
                name: input.name,
                phone: phoneOf(input.phone),
                ...(input.slots ? { slots: input.slots } : {}),
                zones: { connect: (input.zoneIds ?? []).map((id) => ({ id })) },
            },
            select: { id: true },
        }));
    }
    /** A rider who is switched off is signed out as well. */
    async editRider(id, body) {
        const input = parseBody(riderPatchSchema, body);
        if (!(await this.prisma.rider.findUnique({ where: { id }, select: { id: true } }))) {
            throw new NotFoundException('Not found');
        }
        const saved = await this.saving(() => this.prisma.rider.update({
            where: { id },
            data: {
                ...(input.name === undefined ? {} : { name: input.name }),
                ...(input.phone === undefined ? {} : { phone: phoneOf(input.phone) }),
                ...(input.slots === undefined ? {} : { slots: input.slots }),
                ...(input.active === undefined ? {} : { active: input.active }),
                ...(input.ratePaisa === undefined ? {} : { payoutRatePaisa: input.ratePaisa }),
                ...(input.zoneIds === undefined ? {} : { zones: { set: input.zoneIds.map((zoneId) => ({ id: zoneId })) } }),
            },
            select: { id: true },
        }));
        if (input.active === false) {
            await this.prisma.riderSession.updateMany({ where: { riderId: id, revokedAt: null }, data: { revokedAt: new Date() } });
        }
        return saved;
    }
    async devices() {
        const [rows, zones] = await Promise.all([
            this.prisma.riderDevice.findMany({
                orderBy: { createdAt: 'desc' },
                take: 200,
                include: { rider: { select: { name: true, locations: { orderBy: { recordedAt: 'desc' }, take: 1 } } } },
            }),
            this.prisma.zone.findMany(),
        ]);
        const staff = await staffNames(this.prisma, rows.map((row) => row.approvedById));
        const devices = rows.map((row) => {
            const point = row.rider.locations[0];
            return {
                id: row.id,
                riderId: row.riderId,
                rider: row.rider.name,
                model: row.model,
                platform: row.platform,
                deviceId: row.deviceId,
                requestedAt: row.createdAt.toISOString(),
                place: point ? (zoneForPoint(zones, Number(point.lat), Number(point.lng))?.name ?? null) : null,
                approvedBy: staff.get(row.approvedById ?? '') ?? null,
                lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
                state: row.approved ? 'ACTIVE' : row.revokedAt === null ? 'WAITING' : row.approvedAt === null ? 'REJECTED' : 'REVOKED',
            };
        });
        return { waiting: devices.filter((row) => row.state === 'WAITING'), approved: devices.filter((row) => row.state !== 'WAITING') };
    }
    /** A rejected or revoked device cannot sign in again, and the sessions it holds stop refreshing. */
    async decideDevice(id, body, actorId, now = new Date()) {
        const { decision } = parseBody(deviceSchema, body);
        const device = await this.prisma.riderDevice.findUnique({ where: { id } });
        if (!device) {
            throw new NotFoundException('Not found');
        }
        if (decision === 'approve') {
            await this.prisma.riderDevice.update({
                where: { id },
                data: { approved: true, approvedById: actorId, approvedAt: now, revokedAt: null },
            });
            return { id, state: 'ACTIVE' };
        }
        if (decision === 'revoke' && !device.approved) {
            throw new ConflictException('This device is not approved');
        }
        if (decision === 'reject' && device.approved) {
            throw new ConflictException('This device is already approved');
        }
        // Sessions are kept per rider, not per device, so the rider signs in again on any other approved phone.
        await this.prisma.$transaction([
            this.prisma.riderDevice.update({ where: { id }, data: { approved: false, revokedAt: now } }),
            this.prisma.riderSession.updateMany({ where: { riderId: device.riderId, revokedAt: null }, data: { revokedAt: now } }),
        ]);
        return { id, state: decision === 'revoke' ? 'REVOKED' : 'REJECTED' };
    }
    async payouts(query, now = new Date()) {
        const period = query.from && query.to ? parseBody(periodSchema, query) : payPeriod(businessDateIso(now));
        return { ...period, rows: await this.payoutRows(period) };
    }
    async setExtras(body) {
        const input = parseBody(extrasSchema, body);
        const period = parseBody(periodSchema, { from: input.from, to: input.to });
        const row = (await this.payoutRows(period)).find((item) => item.riderId === input.riderId);
        if (!row) {
            throw new NotFoundException('Not found');
        }
        if (row.status === 'PAID') {
            throw new BadRequestException('That statement is already paid');
        }
        const next = { ...row, bonus: input.bonus, deductions: input.deductions };
        const total = payoutTotal(next);
        if (total === null) {
            throw new BadRequestException('Deductions are more than the payout');
        }
        await this.writePayout(period, { ...next, total }, null);
        return { riderId: row.riderId, total };
    }
    /** Freeze each rider's figures for the period and record who paid them. The cash itself is handed over outside the system. */
    async pay(body, actorId) {
        const input = parseBody(paySchema, body);
        const period = parseBody(periodSchema, { from: input.from, to: input.to });
        const rows = (await this.payoutRows(period)).filter((row) => input.riderIds.includes(row.riderId));
        if (rows.length !== new Set(input.riderIds).size) {
            throw new NotFoundException('Not found');
        }
        const due = rows.filter((row) => row.status === 'DUE');
        if (due.length === 0) {
            throw new BadRequestException('That statement is already paid');
        }
        const unset = due.find((row) => row.ratePaisa < 1);
        if (unset) {
            throw new BadRequestException(`Set a per-delivery rate first: ${unset.rider}`);
        }
        for (const row of due) {
            await this.writePayout(period, row, actorId);
        }
        return { paid: due.length, total: due.reduce((sum, row) => sum + row.total, 0) };
    }
    async payoutRows(period) {
        const range = { gte: asDay(period.from), lte: asDay(period.to) };
        const [riders, counts, saved] = await Promise.all([
            this.prisma.rider.findMany({ orderBy: { name: 'asc' }, include: { zones: { select: { id: true } } } }),
            this.prisma.delivery.groupBy({ by: ['riderId'], where: { status: 'DELIVERED', date: range, riderId: { not: null } }, _count: true }),
            this.prisma.riderPayout.findMany({ where: { periodStart: asDay(period.from), periodEnd: asDay(period.to) } }),
        ]);
        return riders.flatMap((rider) => {
            const stored = saved.find((row) => row.riderId === rider.id);
            const delivered = counts.find((row) => row.riderId === rider.id)?._count ?? 0;
            if (!rider.active && delivered === 0 && !stored) {
                return [];
            }
            const paid = stored?.status === 'PAID';
            const figures = {
                deliveries: paid ? stored.deliveries : delivered,
                ratePaisa: paid ? stored.ratePaisa : rider.payoutRatePaisa,
                bonus: stored?.bonus ?? 0,
                deductions: stored?.deductions ?? 0,
            };
            return [{
                    riderId: rider.id,
                    rider: rider.name,
                    zoneIds: rider.zones.map((zone) => zone.id),
                    ...figures,
                    total: paid ? stored.amount : (payoutTotal(figures) ?? 0),
                    status: paid ? 'PAID' : 'DUE',
                }];
        });
    }
    async writePayout(period, row, paidBy) {
        const key = { riderId: row.riderId, periodStart: asDay(period.from), periodEnd: asDay(period.to) };
        const data = {
            deliveries: row.deliveries,
            ratePaisa: row.ratePaisa,
            bonus: row.bonus,
            deductions: row.deductions,
            amount: row.total,
            ...(paidBy ? { status: 'PAID', paidAt: new Date(), paidBy } : {}),
        };
        await this.prisma.$transaction(async (tx) => {
            const changed = await tx.riderPayout.updateMany({ where: { ...key, status: 'OPEN' }, data });
            if (changed.count === 0) {
                await tx.riderPayout.create({ data: { ...key, ...data } });
            }
        });
    }
    async saving(write) {
        try {
            return await write();
        }
        catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ConflictException('This phone is already a rider');
            }
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('Not found');
            }
            throw error;
        }
    }
};
FleetService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(NotifyService)),
    __metadata("design:paramtypes", [PrismaClient,
        NotifyService])
], FleetService);
export { FleetService };
function phoneOf(value) {
    const phone = customerPhone(value);
    if (!phone) {
        throw new BadRequestException('Enter a phone number');
    }
    return phone;
}
//# sourceMappingURL=fleet.service.js.map