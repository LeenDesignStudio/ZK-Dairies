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
import { mondayOf, qtyBetween, stockOnHand, temperatureAlert } from './balance.js';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MIN = 0;
const DEFAULT_MAX = 4;
const DEFAULT_EXPIRY_DAYS = 3;
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function isoDate(value) {
    return value.toISOString().slice(0, 10);
}
function jsonNumber(value, fallback) {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
        return Number(value);
    }
    return fallback;
}
function karachiDay(iso) {
    const start = new Date(`${iso}T00:00:00+05:00`);
    return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}
export function parseInventoryDate(value, now = new Date()) {
    if (value === undefined || value.length === 0) {
        return businessDateIso(now);
    }
    if (!DATE.test(value)) {
        throw new BadRequestException('date: invalid');
    }
    return value;
}
let InventoryService = class InventoryService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async board(date) {
        const settings = await this.prisma.setting.findMany({
            where: { key: { in: ['coldchain.min', 'coldchain.max', 'inventory.expiryDays'] } },
        });
        const setting = (key, fallback) => jsonNumber(settings.find((row) => row.key === key)?.value, fallback);
        const min = setting('coldchain.min', DEFAULT_MIN);
        const max = setting('coldchain.max', DEFAULT_MAX);
        const expiryDays = setting('inventory.expiryDays', DEFAULT_EXPIRY_DAYS);
        const day = karachiDay(date);
        const [products, movements, batches, logs] = await Promise.all([
            this.prisma.product.findMany({ where: { active: true }, orderBy: [{ name: 'asc' }, { unit: 'asc' }] }),
            this.prisma.stockMovement.findMany({
                where: { date: { lte: asDate(date) } },
                include: { product: true },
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
        const totals = new Map(stockOnHand(movements.map((movement) => ({
            productId: movement.productId,
            name: movement.product.name,
            unit: movement.product.unit,
            type: movement.type,
            qty: movement.qty,
            date: isoDate(movement.date),
        })), date).map((row) => [row.productId, row]));
        const receivedAt = new Map();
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
            })),
        };
    }
    async receive(input) {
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
            data: { type: 'IN', productId: input.productId, batchId: batch.id, qty: input.qty, date: asDate(input.date) },
        });
        return { id: batch.id };
    }
    async move(input) {
        await this.product(input.productId);
        if (input.batchId) {
            const batch = await this.prisma.inventoryBatch.findUnique({ where: { id: input.batchId } });
            if (!batch || batch.productId !== input.productId) {
                throw new BadRequestException('batchId: unknown');
            }
        }
        const movement = await this.prisma.stockMovement.create({
            data: {
                type: input.type,
                productId: input.productId,
                batchId: input.batchId,
                qty: input.qty,
                date: asDate(input.date),
            },
        });
        return { id: movement.id };
    }
    async temperature(input, userId) {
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
    async product(id) {
        const product = await this.prisma.product.findUnique({ where: { id } });
        if (!product) {
            throw new BadRequestException('productId: unknown');
        }
    }
};
InventoryService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], InventoryService);
export { InventoryService };
//# sourceMappingURL=inventory.service.js.map