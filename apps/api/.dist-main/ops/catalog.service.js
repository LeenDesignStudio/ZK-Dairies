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
import { InventoryService } from '../inventory/inventory.service.js';
import { stockOnHand } from '../inventory/balance.js';
import { asDay, dayIso } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { addIsoDays } from '../schedule/plan.js';
import { slotSettings } from '../schedule/closures.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { SLOT_SETTING, slotSettingsSchema } from '../schedule/slots.js';
import { polygonContains } from '../whatsapp/zone.js';
import { polygonFromPoints } from './rules.js';
const CATEGORIES = ['MILK', 'YOGURT', 'BUTTER_GHEE', 'OTHER'];
const pointSchema = z.object({ lat: z.number().finite(), lng: z.number().finite() });
const slotsSchema = z.array(z.enum(['MORNING', 'EVENING'])).min(1).max(2);
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const price = z.number().int().positive().max(100_000_000);
const productFields = {
    name: z.string().trim().min(1).max(80),
    unit: z.string().trim().min(1).max(20),
    price,
    addon: z.boolean(),
};
const extraFields = {
    category: z.enum(CATEGORIES),
    reorderAt: z.number().int().min(0).max(100_000),
    inApp: z.boolean(),
};
const productSchema = z.object({ ...productFields, ...z.object(extraFields).partial().shape });
const productPatchSchema = z.object({ ...productFields, ...extraFields, active: z.boolean() }).partial();
const stockSchema = z.object({ qty: z.number().int().positive().max(100_000), expiry: dateField });
const priceSchema = z.object({ price, effectiveFrom: dateField });
const zoneFields = {
    name: z.string().trim().min(1).max(80),
    slots: slotsSchema,
    points: z.array(pointSchema).min(3).max(40),
    minBalance: z.number().int().min(0).max(100_000_000),
    active: z.boolean(),
    riderIds: z.array(z.string().min(1)).max(100),
};
const zoneSchema = z.object({ ...zoneFields, minBalance: zoneFields.minBalance.optional(), active: z.boolean().optional(), riderIds: zoneFields.riderIds.optional() });
const zonePatchSchema = z.object(zoneFields).partial();
let CatalogService = class CatalogService {
    prisma;
    inventory;
    schedule;
    constructor(prisma, inventory, schedule) {
        this.prisma = prisma;
        this.inventory = inventory;
        this.schedule = schedule;
    }
    slots() {
        return slotSettings(this.prisma);
    }
    /** The hours and days the dairy delivers. Days already planned follow the change. */
    async saveSlots(body) {
        const value = parseBody(slotSettingsSchema, body);
        await this.prisma.setting.upsert({ where: { key: SLOT_SETTING }, create: { key: SLOT_SETTING, value }, update: { value } });
        await this.schedule.generate();
        return value;
    }
    async products(now = new Date()) {
        const today = businessDateIso(now);
        const [products, movements, settings, sold] = await Promise.all([
            this.prisma.product.findMany({
                orderBy: [{ addon: 'asc' }, { name: 'asc' }, { unit: 'asc' }],
                include: { prices: { where: { appliedAt: null }, orderBy: { effectiveFrom: 'asc' }, take: 1 } },
            }),
            this.prisma.stockMovement.findMany({ include: { product: true } }),
            this.prisma.setting.findMany({
                where: { key: { in: ['cutoff.changes', 'billing.weekday', 'billing.hour', 'billing.reminderDays'] } },
            }),
            this.soldSince(addIsoDays(today, -6), today),
        ]);
        const totals = stockOnHand(movements.flatMap((row) => {
            const kind = stockKind(row.type);
            return kind
                ? [{ productId: row.productId, name: row.product.name, unit: row.product.unit, type: kind, qty: row.qty, date: dayIso(row.date) }]
                : [];
        }), today);
        const onHand = new Map(totals.map((row) => [row.productId, row.onHand]));
        const setting = (key) => settings.find((row) => row.key === key)?.value;
        return {
            products: products.map((product) => {
                const next = product.prices[0];
                const held = onHand.get(product.id) ?? 0;
                return {
                    id: product.id,
                    name: product.name,
                    unit: product.unit,
                    price: product.price,
                    active: product.active,
                    addon: product.addon,
                    category: product.category,
                    inApp: product.inApp,
                    reorderAt: product.reorderAt,
                    onHand: held,
                    stock: stockLevel(held, product.reorderAt),
                    soldThisWeek: sold.get(product.id) ?? 0,
                    nextPrice: next ? { id: next.id, price: next.price, from: dayIso(next.effectiveFrom) } : null,
                };
            }),
            rules: {
                changeCutoff: clockSetting(setting('cutoff.changes'), '21:00'),
                weekday: weekdaySetting(setting('billing.weekday')),
                hour: hourSetting(setting('billing.hour'), 6),
                reminderDays: reminderDaysSetting(setting('billing.reminderDays')),
            },
        };
    }
    async addProduct(body) {
        return this.prisma.product.create({ data: parseBody(productSchema, body), select: { id: true } });
    }
    async editProduct(id, body) {
        const input = parseBody(productPatchSchema, body);
        await this.requireProduct(id);
        return this.prisma.product.update({ where: { id }, data: input, select: { id: true } });
    }
    /** The nightly schedule job moves the price into place on the day. Earlier deliveries keep the old price. */
    async schedulePrice(id, body, actorId, now = new Date()) {
        const input = parseBody(priceSchema, body);
        await this.requireProduct(id);
        if (input.effectiveFrom <= businessDateIso(now)) {
            throw new BadRequestException('Choose a date after today');
        }
        return this.prisma.productPrice.upsert({
            where: { productId_effectiveFrom: { productId: id, effectiveFrom: asDay(input.effectiveFrom) } },
            create: { productId: id, price: input.price, effectiveFrom: asDay(input.effectiveFrom), createdBy: actorId },
            update: { price: input.price, createdBy: actorId },
            select: { id: true },
        });
    }
    async cancelPrice(id, priceId) {
        const gone = await this.prisma.productPrice.deleteMany({ where: { id: priceId, productId: id, appliedAt: null } });
        if (gone.count === 0) {
            throw new NotFoundException('Not found');
        }
        return { id: priceId };
    }
    receiveStock(id, body) {
        const input = parseBody(stockSchema, body);
        return this.inventory.receive({ date: businessDateIso(new Date()), productId: id, qty: input.qty, expiry: input.expiry, source: 'addon' });
    }
    async zones() {
        const [rows, leads] = await Promise.all([
            this.prisma.zone.findMany({
                orderBy: { name: 'asc' },
                include: { riders: { where: { active: true }, select: { id: true } }, addresses: { select: { customerId: true } } },
            }),
            this.openLeads(),
        ]);
        return rows.map((zone) => ({
            id: zone.id,
            name: zone.name,
            active: zone.active,
            slots: zone.slots,
            minBalance: zone.minBalance,
            polygon: zone.polygon,
            riders: zone.riders.length,
            riderIds: zone.riders.map((rider) => rider.id),
            customers: new Set(zone.addresses.map((address) => address.customerId)).size,
            leads: leads.filter((lead) => polygonContains(zone.polygon, lead.lat, lead.lng)).length,
        }));
    }
    /** Who is inside a shape that has not been saved yet. Corners are written as lat,lng;lat,lng. */
    async inside(corners) {
        const points = corners.split(';').map((pair) => pair.split(',').map(Number));
        const polygon = polygonFromPoints(points.map(([lat, lng]) => ({ lat: lat ?? Number.NaN, lng: lng ?? Number.NaN })));
        if (!polygon) {
            throw new BadRequestException('A zone needs at least three points');
        }
        const [addresses, leads] = await Promise.all([
            this.prisma.address.findMany({ where: { customer: { status: { not: 'INACTIVE' } } }, select: { customerId: true, lat: true, lng: true } }),
            this.openLeads(),
        ]);
        const within = addresses.filter((row) => polygonContains(polygon, Number(row.lat), Number(row.lng)));
        return {
            customers: new Set(within.map((row) => row.customerId)).size,
            leads: leads.filter((lead) => polygonContains(polygon, lead.lat, lead.lng)).length,
        };
    }
    async addZone(body) {
        const input = parseBody(zoneSchema, body);
        return this.savingZone(() => this.prisma.zone.create({
            data: {
                name: input.name,
                slots: input.slots,
                polygon: shapeOf(input.points),
                minBalance: input.minBalance ?? 0,
                active: input.active ?? true,
                riders: { connect: (input.riderIds ?? []).map((id) => ({ id })) },
            },
            select: { id: true },
        }));
    }
    async editZone(id, body) {
        const { points, riderIds, ...input } = parseBody(zonePatchSchema, body);
        await this.requireZone(id);
        return this.savingZone(() => this.prisma.zone.update({
            where: { id },
            data: {
                ...input,
                ...(points ? { polygon: shapeOf(points) } : {}),
                ...(riderIds ? { riders: { set: riderIds.map((riderId) => ({ id: riderId })) } } : {}),
            },
            select: { id: true },
        }));
    }
    /** Only a zone nobody has ever used can go. A used zone is switched off, so old deliveries keep their place. */
    async deleteZone(id) {
        await this.requireZone(id);
        const [addresses, deliveries] = await Promise.all([
            this.prisma.address.count({ where: { zoneId: id } }),
            this.prisma.delivery.count({ where: { zoneId: id } }),
        ]);
        if (addresses > 0 || deliveries > 0) {
            throw new ConflictException('This zone has customers or deliveries. Switch it off instead');
        }
        return this.prisma.zone.delete({ where: { id }, select: { id: true } });
    }
    async openLeads() {
        const rows = await this.prisma.lead.findMany({
            where: { status: { in: ['OUT_OF_ZONE', 'CONTACTED'] }, lat: { not: null }, lng: { not: null } },
            select: { lat: true, lng: true },
        });
        return rows.map((row) => ({ lat: Number(row.lat), lng: Number(row.lng) }));
    }
    async soldSince(from, to) {
        const range = { gte: asDay(from), lte: asDay(to) };
        const [deliveries, lines] = await Promise.all([
            this.prisma.delivery.findMany({
                where: { status: 'DELIVERED', date: range },
                select: { qty: true, subscription: { select: { productId: true } } },
            }),
            this.prisma.orderLine.findMany({
                where: { order: { date: range, status: { in: ['CONFIRMED', 'FULFILLED'] } } },
                select: { qty: true, productId: true },
            }),
        ]);
        const sold = new Map();
        for (const row of [...deliveries.map((item) => ({ productId: item.subscription.productId, qty: item.qty })), ...lines]) {
            sold.set(row.productId, (sold.get(row.productId) ?? 0) + row.qty);
        }
        return sold;
    }
    async requireProduct(id) {
        if (!(await this.prisma.product.findUnique({ where: { id }, select: { id: true } }))) {
            throw new NotFoundException('Not found');
        }
    }
    async requireZone(id) {
        if (!(await this.prisma.zone.findUnique({ where: { id }, select: { id: true } }))) {
            throw new NotFoundException('Not found');
        }
    }
    async savingZone(write) {
        try {
            return await write();
        }
        catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new ConflictException('That zone name is already used');
            }
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
                throw new NotFoundException('Not found');
            }
            throw error;
        }
    }
};
CatalogService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(InventoryService)),
    __param(2, Inject(ScheduleService)),
    __metadata("design:paramtypes", [PrismaClient,
        InventoryService,
        ScheduleService])
], CatalogService);
export { CatalogService };
export function stockLevel(onHand, reorderAt) {
    if (onHand <= 0) {
        return 'OUT';
    }
    return onHand <= reorderAt ? 'LOW' : 'OK';
}
function shapeOf(points) {
    const polygon = polygonFromPoints(points);
    if (!polygon) {
        throw new BadRequestException('A zone needs at least three points');
    }
    return polygon;
}
function stockKind(value) {
    return value === 'IN' || value === 'OUT_TO_ROUTE' || value === 'RETURN' || value === 'WASTE' ? value : null;
}
function clockSetting(value, fallback) {
    return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : fallback;
}
function hourSetting(value, fallback) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23 ? value : fallback;
}
function weekdaySetting(value) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6 ? value : 1;
}
function reminderDaysSetting(value) {
    const fallback = [2, 5, 7];
    if (!Array.isArray(value)) {
        return fallback;
    }
    const days = value.filter((item) => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 60);
    const unique = [...new Set(days)].sort((left, right) => left - right);
    return unique.length > 0 ? unique : fallback;
}
//# sourceMappingURL=catalog.service.js.map