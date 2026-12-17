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
import { z } from 'zod';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { parseBody } from '../parse.js';
import { addIsoDays } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { earliestChangeDate, parseCutoff } from '../whatsapp/cutoff.js';
import { asDay, dayIso, isoDate, resumeFrom, spanDays } from './rules.js';
const VACATION_DAYS = 60;
const AHEAD_DAYS = 90;
/** "Until you resume". Resuming cuts the pause short. */
const OPEN_PAUSE_DAYS = 365;
const day = z.string().refine((value) => isoDate(value) !== null, 'Choose a date we can deliver');
const pauseSchema = z.object({ from: day.optional() });
const daySchema = z.object({ date: day });
const vacationSchema = z.object({
    from: day,
    /** Last day without milk. */
    to: day,
    planIds: z.array(z.string().min(1)).min(1).max(20),
    remind: z.boolean().default(false),
});
const cancelSchema = z.object({ reason: z.string().trim().max(200).optional() });
const include = {
    product: true,
    address: { include: { zone: true } },
    pauses: { orderBy: { fromDate: 'asc' } },
    changes: { orderBy: { createdAt: 'desc' }, take: 1 },
};
let PlansService = class PlansService {
    prisma;
    customers;
    schedules;
    wallets;
    constructor(prisma, customers, schedules, wallets) {
        this.prisma = prisma;
        this.customers = customers;
        this.schedules = schedules;
        this.wallets = wallets;
    }
    /** The time customers must change tomorrow's delivery by, and the first date still open. */
    async cutoff(now = new Date()) {
        const row = await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } });
        const time = typeof row?.value === 'string' && parseCutoff(row.value) !== null ? row.value : '21:00';
        return { time, from: earliestChangeDate(now, time) };
    }
    async list(header, now = new Date()) {
        const customerId = await this.customers.customerId(header);
        const rows = await this.prisma.subscription.findMany({ where: { customerId, status: { not: 'CANCELLED' } }, include, orderBy: { createdAt: 'asc' } });
        const today = businessDateIso(now);
        return rows.map((row) => view(row, today));
    }
    async pause(header, id, body) {
        const input = parseBody(pauseSchema, body ?? {});
        const row = await this.own(header, id);
        const from = await this.openDay(input.from);
        await this.prisma.pause.create({
            data: { subscriptionId: row.id, fromDate: asDay(from), toDate: asDay(addIsoDays(from, OPEN_PAUSE_DAYS)), reason: 'open' },
        });
        await this.schedules.generate();
        return { from };
    }
    /** Milk starts again on the first day that is still open for changes. */
    async resume(header, id) {
        const row = await this.own(header, id);
        const { from } = await this.cutoff();
        if (row.status === 'PAUSED' && row.changes[0]?.source === 'WALLET') {
            throw new BadRequestException('Top up your wallet to start this plan again');
        }
        const plan = resumeFrom(row.pauses.map((pause) => ({ id: pause.id, fromDate: dayIso(pause.fromDate), toDate: dayIso(pause.toDate) })), from, addIsoDays(from, -1));
        await this.prisma.$transaction(async (tx) => {
            await tx.pause.deleteMany({ where: { id: { in: plan.remove } } });
            for (const item of plan.shorten) {
                await tx.pause.update({ where: { id: item.id }, data: { toDate: asDay(item.toDate) } });
            }
            if (row.status === 'PAUSED') {
                await tx.subscription.update({ where: { id: row.id }, data: { status: 'ACTIVE' } });
                await tx.subscriptionChange.create({
                    data: { subscriptionId: row.id, qtyPerDay: row.qtyPerDay, slot: row.slot, status: 'ACTIVE', source: 'APP' },
                });
            }
        });
        await this.schedules.generate();
        return { from };
    }
    async skip(header, id, body) {
        const input = parseBody(daySchema, body);
        const row = await this.own(header, id);
        const date = await this.openDay(input.date);
        const covered = row.pauses.some((pause) => dayIso(pause.fromDate) <= date && dayIso(pause.toDate) >= date);
        if (!covered) {
            await this.prisma.pause.create({ data: { subscriptionId: row.id, fromDate: asDay(date), toDate: asDay(date), reason: 'skip' } });
            await this.schedules.generate();
        }
        return { date };
    }
    async vacation(header, body) {
        const input = parseBody(vacationSchema, body);
        const from = await this.openDay(input.from);
        const span = spanDays(from, input.to);
        if (span === null || span < 0 || span >= VACATION_DAYS) {
            throw new BadRequestException('Choose a vacation of 60 days or less');
        }
        const plans = await Promise.all([...new Set(input.planIds)].map((id) => this.own(header, id)));
        await this.prisma.$transaction(plans.map((plan) => this.prisma.pause.create({
            data: { subscriptionId: plan.id, fromDate: asDay(from), toDate: asDay(input.to), reason: 'vacation', remind: input.remind },
        })));
        await this.schedules.generate();
        return { plans: plans.length };
    }
    async cancel(header, id, body) {
        const input = parseBody(cancelSchema, body ?? {});
        const row = await this.own(header, id);
        await this.prisma.$transaction([
            this.prisma.subscription.update({ where: { id: row.id }, data: { status: 'CANCELLED', cancelReason: input.reason ?? null } }),
            this.prisma.subscriptionChange.create({
                data: { subscriptionId: row.id, qtyPerDay: row.qtyPerDay, slot: row.slot, status: 'CANCELLED', source: 'APP' },
            }),
        ]);
        await this.schedules.generate();
        return { status: 'CANCELLED' };
    }
    async orders(header) {
        const customerId = await this.customers.customerId(header);
        const cutoff = await this.cutoff();
        const rows = await this.prisma.order.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take: 60,
            include: { address: true, lines: { include: { product: true } } },
        });
        return rows.map((row) => ({
            id: row.id,
            number: row.number,
            date: dayIso(row.date),
            total: row.total,
            status: row.status,
            canCancel: row.status === 'CONFIRMED' && dayIso(row.date) >= cutoff.from,
            cutoff: cutoff.time,
            address: row.address?.label ?? '',
            lines: row.lines.map((line) => ({
                productId: line.productId,
                product: line.product.name,
                unit: line.product.unit,
                qty: line.qty,
                amount: line.amount,
            })),
        }));
    }
    /** The charge is reversed in the ledger. The key makes a second tap return the same reversal. */
    async cancelOrder(header, id) {
        const customerId = await this.customers.customerId(header);
        const order = await this.prisma.order.findFirst({ where: { id, customerId } });
        if (!order) {
            throw new NotFoundException('Order not found');
        }
        if (order.status === 'CANCELLED') {
            return { status: 'CANCELLED' };
        }
        if (order.status !== 'CONFIRMED' || dayIso(order.date) < (await this.cutoff()).from) {
            throw new BadRequestException('It is too late to cancel this order');
        }
        const charge = await this.prisma.ledgerEntry.findFirst({ where: { refType: 'Order', refId: id, type: 'ORDER_CHARGE' } });
        if (charge) {
            await this.wallets.reverse(charge.id, `order-cancel:${id}`);
        }
        await this.prisma.order.update({ where: { id }, data: { status: 'CANCELLED' } });
        return { status: 'CANCELLED' };
    }
    /** A date the customer may still change. Without a date, the first one. */
    async openDay(value) {
        const { from } = await this.cutoff();
        if (value === undefined) {
            return from;
        }
        if (value < from) {
            throw new BadRequestException('It is too late to change that day');
        }
        const span = spanDays(from, value);
        if (span === null || span > AHEAD_DAYS) {
            throw new BadRequestException('Choose a date we can deliver');
        }
        return value;
    }
    async own(header, id) {
        const customerId = await this.customers.customerId(header);
        const row = await this.prisma.subscription.findFirst({ where: { id, customerId }, include });
        if (!row) {
            throw new NotFoundException('Subscription not found');
        }
        if (row.status === 'CANCELLED') {
            throw new BadRequestException('This subscription is cancelled');
        }
        return row;
    }
};
PlansService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(CustomerAuthService)),
    __param(2, Inject(ScheduleService)),
    __param(3, Inject(WalletService)),
    __metadata("design:paramtypes", [PrismaClient,
        CustomerAuthService,
        ScheduleService,
        WalletService])
], PlansService);
export { PlansService };
function view(row, today) {
    const ahead = row.pauses.filter((item) => dayIso(item.toDate) >= today);
    const pause = ahead.find((item) => item.reason !== 'skip') ?? ahead[0];
    const tomorrow = addIsoDays(today, 1);
    const covering = row.pauses.some((item) => item.reason !== 'skip' && dayIso(item.fromDate) <= tomorrow && dayIso(item.toDate) >= tomorrow);
    return {
        id: row.id,
        productId: row.productId,
        product: row.product.name,
        unit: row.product.unit,
        price: row.product.price,
        qty: row.qtyPerDay,
        slot: row.slot,
        days: row.days,
        status: row.status === 'ACTIVE' && covering ? 'PAUSED' : row.status,
        onHold: row.status === 'PAUSED' && row.changes[0]?.source === 'WALLET',
        startDate: dayIso(row.startDate),
        addressId: row.addressId,
        address: row.address.label,
        zone: row.address.zone.name,
        slots: row.address.zone.slots,
        pause: pause
            ? { from: dayIso(pause.fromDate), to: dayIso(pause.toDate), openEnded: pause.reason === 'open', kind: pause.reason ?? '' }
            : null,
    };
}
//# sourceMappingURL=plans.service.js.map