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
import { Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso, tileOf } from '@zk/shared';
import { distanceKm } from '../dispatch/route-order.js';
import { asDay, dayIso } from '../me/rules.js';
import { MAPS } from '../providers/tokens.js';
import { paysCash } from '../reconciliation/reconcile.js';
import { RiderAuthService } from '../rider-auth/rider-auth.service.js';
import { addonLines } from './addons.js';
import { averageStars, onTime, percent, receiptNumber, weekDays } from './rules.js';
import { CASH_RECEIVERS } from './run.service.js';
const MAP_ZOOM = 16;
const TILE = 256;
const TILE_CACHE = 300;
const DAY_MS = 86_400_000;
/** Karachi is five hours ahead of UTC all year. */
const KARACHI_MS = 5 * 60 * 60 * 1000;
const stopInclude = {
    proof: true,
    subscription: {
        include: {
            product: true,
            address: true,
            customer: {
                include: { wallet: true, payments: { where: { status: 'CONFIRMED' }, select: { method: true } } },
            },
        },
    },
};
/** What the rider app reads. Writes are in RunService. */
let RunDayService = class RunDayService {
    prisma;
    riders;
    maps;
    tiles = new Map();
    constructor(prisma, riders, maps) {
        this.prisma = prisma;
        this.riders = riders;
        this.maps = maps;
    }
    async home(header) {
        const riderId = await this.riders.riderId(header);
        const now = new Date();
        const today = asDay(businessDateIso(now));
        const [rider, shift, deliveries, cash, day, collection, routes, stars, receivers] = await Promise.all([
            this.rider(riderId),
            this.prisma.riderShift.findFirst({ where: { riderId }, orderBy: { startedAt: 'desc' } }),
            this.prisma.delivery.findMany({ where: { riderId, date: today }, include: { proof: true } }),
            this.cashLines(riderId, today),
            this.prisma.reconciliationDay.findUnique({ where: { date_riderId: { date: today, riderId } } }),
            this.prisma.cashCollection.findUnique({ where: { date_riderId: { date: today, riderId } } }),
            this.routes(riderId, today),
            this.stars(riderId, now),
            this.receivers(),
        ]);
        const delivered = deliveries.filter((row) => row.status === 'DELIVERED');
        const failed = deliveries.filter((row) => row.status === 'FAILED');
        const punctual = delivered.filter((row) => onTime(row.slot, row.proof?.createdAt ?? row.updatedAt)).length;
        const open = shift !== null && shift.endedAt === null;
        return {
            name: rider.name,
            phone: rider.phone,
            zones: rider.zones.map((zone) => zone.name),
            shiftOpen: open,
            startedAt: open ? shift.startedAt.toISOString() : null,
            minutes: shift ? shiftMinutes(shift, now) : 0,
            total: deliveries.length,
            delivered: delivered.length,
            failed: failed.length,
            failReason: topReason(failed.map((row) => row.failureReason)),
            missed: failed.length + deliveries.filter((row) => row.status === 'MISSED').length,
            skipped: deliveries.filter((row) => row.status === 'SKIPPED').length,
            returned: failed.reduce((sum, row) => sum + row.qty, 0),
            onTime: punctual,
            onTimeRate: percent(punctual, delivered.length),
            rating: stars,
            collected: collection?.amount ?? 0,
            invoiceCash: sumOf(cash, 'INVOICE'),
            walletCash: sumOf(cash, 'WALLET'),
            handed: day?.handedAmount ?? 0,
            closed: day?.closedAt != null,
            cashExpected: routes.flatMap((route) => route.stops).reduce((sum, stop) => sum + (stop.status === 'FAILED' ? 0 : stop.cashDue), 0),
            receivers,
        };
    }
    async route(header) {
        const riderId = await this.riders.riderId(header);
        return this.routes(riderId, asDay(businessDateIso(new Date())));
    }
    async stop(header, id) {
        const riderId = await this.riders.riderId(header);
        const delivery = await this.prisma.delivery.findFirst({ where: { id, riderId }, include: { stop: true, ...stopInclude } });
        if (!delivery) {
            throw new NotFoundException('Not found');
        }
        const addons = delivery.routeId ? await addonLines(this.prisma, [delivery.routeId]) : [];
        const index = delivery.stop
            ? await this.prisma.routeStop.count({ where: { routeId: delivery.stop.routeId, position: { lte: delivery.stop.position } } })
            : 0;
        return { ...stopView(delivery, delivery.stop?.position ?? 0, index, addons), slot: delivery.slot, proof: delivery.proof?.type ?? null };
    }
    async cash(header) {
        const riderId = await this.riders.riderId(header);
        return this.cashLines(riderId, asDay(businessDateIso(new Date())));
    }
    async profile(header, deviceId) {
        const riderId = await this.riders.riderId(header);
        const now = new Date();
        const week = weekDays(now);
        const range = { gte: asDay(week[0] ?? ''), lte: asDay(week[6] ?? '') };
        const [rider, deliveries, days, stars, device] = await Promise.all([
            this.rider(riderId),
            this.prisma.delivery.findMany({ where: { riderId, date: range }, include: { proof: true } }),
            this.prisma.reconciliationDay.findMany({ where: { riderId, date: range }, select: { handedAmount: true } }),
            this.stars(riderId, now),
            deviceId ? this.prisma.riderDevice.findUnique({ where: { riderId_deviceId: { riderId, deviceId } } }) : null,
        ]);
        return {
            name: rider.name,
            phone: rider.phone,
            since: rider.createdAt.toISOString(),
            zones: rider.zones.map((zone) => zone.name),
            rating: stars,
            week: week.map((date) => {
                const done = deliveries.filter((row) => row.status === 'DELIVERED' && dayIso(row.date) === date);
                return { date, rate: percent(done.filter((row) => onTime(row.slot, row.proof?.createdAt ?? row.updatedAt)).length, done.length) };
            }),
            delivered: deliveries.filter((row) => row.status === 'DELIVERED').length,
            missed: deliveries.filter((row) => row.status === 'FAILED' || row.status === 'MISSED').length,
            handed: days.reduce((sum, row) => sum + row.handedAmount, 0),
            device: device ? { model: device.model, approved: device.approved && device.revokedAt === null } : null,
        };
    }
    /** A small street map around the stop, as images the phone can keep for later. */
    async map(header, id) {
        const riderId = await this.riders.riderId(header);
        const delivery = await this.prisma.delivery.findFirst({
            where: { id, riderId },
            include: { subscription: { include: { address: true } } },
        });
        if (!delivery) {
            throw new NotFoundException('Not found');
        }
        const { lat, lng } = delivery.subscription.address;
        const centre = tileOf(Number(lat), Number(lng), MAP_ZOOM);
        const left = Math.floor(centre.x) - 1;
        const top = Math.floor(centre.y) - 1;
        const cells = [0, 1, 2].flatMap((row) => [0, 1, 2].map((column) => ({ column, row })));
        const [tiles, travel] = await Promise.all([
            Promise.all(cells.map(async (cell) => ({ ...cell, uri: await this.tile(left + cell.column, top + cell.row) }))),
            this.travel(riderId, { lat: lat.toString(), lng: lng.toString() }),
        ]);
        return {
            attribution: this.maps.attribution(),
            size: TILE,
            x: Math.round((centre.x - left) * TILE),
            y: Math.round((centre.y - top) * TILE),
            tiles: tiles.flatMap((tile) => (tile.uri ? [{ x: tile.column * TILE, y: tile.row * TILE, uri: tile.uri }] : [])),
            meters: travel?.meters ?? null,
            seconds: travel?.seconds ?? null,
        };
    }
    async travel(riderId, destination) {
        const last = await this.prisma.riderLocation.findFirst({ where: { riderId }, orderBy: { recordedAt: 'desc' } });
        if (!last) {
            return null;
        }
        try {
            return await this.maps.eta({ origin: { lat: last.lat.toString(), lng: last.lng.toString() }, destination });
        }
        catch {
            return null;
        }
    }
    async tile(x, y) {
        const key = `${x}/${y}`;
        const saved = this.tiles.get(key);
        if (saved) {
            return saved;
        }
        try {
            const image = await this.maps.tile(MAP_ZOOM, x, y);
            const uri = `data:${image.contentType};base64,${Buffer.from(image.body).toString('base64')}`;
            const oldest = this.tiles.keys().next().value;
            if (this.tiles.size >= TILE_CACHE && oldest !== undefined) {
                this.tiles.delete(oldest);
            }
            this.tiles.set(key, uri);
            return uri;
        }
        catch {
            return null;
        }
    }
    async routes(riderId, date) {
        const [routes, depot] = await Promise.all([
            this.prisma.route.findMany({
                where: { riderId, date },
                include: {
                    loadOut: true,
                    stops: { orderBy: { position: 'asc' }, include: { delivery: { include: { zone: true, ...stopInclude } } } },
                },
                orderBy: { slot: 'asc' },
            }),
            this.prisma.setting.findUnique({ where: { key: 'depot' } }),
        ]);
        const addons = await addonLines(this.prisma, routes.map((route) => route.id));
        return routes.map((route) => {
            const stops = route.stops.map((stop, index) => stopView(stop.delivery, stop.position, index + 1, addons));
            const planned = [
                ...stops.map((stop) => ({ productId: stop.productId, name: stop.product, unit: stop.unit, qty: stop.qty })),
                ...addons.filter((line) => stops.some((stop) => stop.id === line.deliveryId)),
            ];
            return {
                id: route.id,
                slot: route.slot,
                zones: [...new Set(route.stops.map((stop) => stop.delivery.zone.name))],
                loaded: route.loadOut !== null,
                load: loadLines(planned, route.loadOut?.counts),
                km: routeKm(pointOf(depot?.value), stops),
                stops,
            };
        });
    }
    async cashLines(riderId, date) {
        const start = date.getTime() - KARACHI_MS;
        const [payments, credits, stops] = await Promise.all([
            this.prisma.payment.findMany({ where: { cashCollection: { riderId, date } }, include: { customer: true }, orderBy: { number: 'asc' } }),
            this.prisma.ledgerEntry.findMany({
                where: {
                    idempotencyKey: { startsWith: `rider-cash:${riderId}:` },
                    createdAt: { gte: new Date(start), lt: new Date(start + DAY_MS) },
                },
                include: { wallet: { include: { customer: true } } },
            }),
            this.prisma.routeStop.findMany({
                where: { route: { riderId, date } },
                orderBy: [{ route: { slot: 'asc' } }, { position: 'asc' }],
                include: { delivery: { include: { subscription: { select: { customerId: true } } } } },
            }),
        ]);
        const order = stops.map((stop) => ({ routeId: stop.routeId, customerId: stop.delivery.subscription.customerId }));
        const invoices = new Map();
        for (const payment of payments) {
            // One handful of cash can pay several invoices. The rider sees it once.
            const key = `${payment.customerId}:${payment.reference ?? payment.id}`;
            const line = invoices.get(key);
            if (line) {
                line.amount += payment.amount;
                continue;
            }
            invoices.set(key, {
                id: payment.id,
                name: payment.customer.name,
                amount: payment.amount,
                kind: 'INVOICE',
                at: payment.createdAt.toISOString(),
                stop: stopIndex(order, payment.customerId),
                receipt: `RC-${payment.number}`,
            });
        }
        const wallet = credits.map((entry) => ({
            id: entry.id,
            name: entry.wallet.customer.name,
            amount: entry.amount,
            kind: 'WALLET',
            at: entry.createdAt.toISOString(),
            stop: stopIndex(order, entry.wallet.customerId),
            receipt: receiptNumber(entry.id),
        }));
        return [...invoices.values(), ...wallet].sort((a, b) => b.at.localeCompare(a.at));
    }
    async stars(riderId, now) {
        const since = new Date(now.getTime() - 30 * DAY_MS);
        const rows = await this.prisma.rating.findMany({ where: { createdAt: { gte: since }, delivery: { riderId } }, select: { stars: true } });
        return averageStars(rows.map((row) => row.stars));
    }
    async receivers() {
        const users = await this.prisma.user.findMany({
            where: { active: true, roles: { some: { role: { code: { in: [...CASH_RECEIVERS] } } } } },
            orderBy: { name: 'asc' },
            select: { id: true, name: true, roles: { select: { role: { select: { code: true } } } } },
        });
        return users.map((user) => ({ id: user.id, name: user.name, role: user.roles[0]?.role.code ?? '' }));
    }
    async rider(id) {
        const rider = await this.prisma.rider.findUnique({ where: { id }, include: { zones: { orderBy: { name: 'asc' } } } });
        if (!rider?.active) {
            throw new UnauthorizedException('Sign in required');
        }
        return rider;
    }
};
RunDayService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(RiderAuthService)),
    __param(2, Inject(MAPS)),
    __metadata("design:paramtypes", [PrismaClient,
        RiderAuthService, Object])
], RunDayService);
export { RunDayService };
function stopView(delivery, position, index, addons) {
    const { customer, address, product } = delivery.subscription;
    const cash = customer.billingMode === 'INVOICE' && paysCash(customer.payments.map((payment) => payment.method));
    const done = delivery.status === 'DELIVERED' || delivery.status === 'FAILED';
    return {
        id: delivery.id,
        position,
        index,
        customerId: customer.id,
        name: customer.name,
        productId: product.id,
        address: address.text,
        instructions: address.instructions ?? '',
        product: product.name,
        unit: product.unit,
        qty: delivery.qty,
        status: delivery.status,
        reason: delivery.failureReason,
        doneAt: done ? (delivery.proof?.createdAt ?? delivery.updatedAt).toISOString() : null,
        lat: address.lat.toString(),
        lng: address.lng.toString(),
        extras: addons.filter((line) => line.deliveryId === delivery.id).map((line) => ({ name: line.name, unit: line.unit, qty: line.qty })),
        wallet: customer.billingMode === 'WALLET' ? (customer.wallet?.balance ?? 0) : null,
        cashDue: cash ? delivery.qty * (delivery.unitPrice ?? product.price) : 0,
    };
}
/** One line for each product, with the count the rider confirmed once there is one. */
export function loadLines(items, counts) {
    const lines = new Map();
    for (const item of items) {
        const line = lines.get(item.productId);
        if (line) {
            line.qty += item.qty;
        }
        else {
            lines.set(item.productId, { productId: item.productId, name: item.name, unit: item.unit, qty: item.qty, taken: 0 });
        }
    }
    const taken = new Map();
    for (const row of Array.isArray(counts) ? counts : []) {
        if (typeof row === 'object' && row !== null && 'productId' in row && 'qty' in row && typeof row.productId === 'string' && typeof row.qty === 'number') {
            taken.set(row.productId, (taken.get(row.productId) ?? 0) + row.qty);
        }
    }
    return [...lines.values()].map((line) => ({ ...line, taken: taken.get(line.productId) ?? line.qty }));
}
/** Where the customer sits on their own route, counted from 1. */
export function stopIndex(stops, customerId) {
    const match = stops.find((stop) => stop.customerId === customerId);
    return match ? stops.filter((stop) => stop.routeId === match.routeId).indexOf(match) + 1 : null;
}
export function topReason(reasons) {
    const counts = new Map();
    for (const reason of reasons) {
        if (reason) {
            counts.set(reason, (counts.get(reason) ?? 0) + 1);
        }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
/** Minutes of today's shift. A shift from another day counts as none. */
export function shiftMinutes(shift, now) {
    if (shift.endedAt && businessDateIso(shift.startedAt) !== businessDateIso(now)) {
        return 0;
    }
    return Math.max(0, Math.round(((shift.endedAt ?? now).getTime() - shift.startedAt.getTime()) / 60_000));
}
function sumOf(lines, kind) {
    return lines.filter((line) => line.kind === kind).reduce((sum, line) => sum + line.amount, 0);
}
function pointOf(value) {
    if (typeof value !== 'object' || value === null || !('lat' in value) || !('lng' in value)) {
        return null;
    }
    const point = { lat: Number(value.lat), lng: Number(value.lng) };
    return Number.isFinite(point.lat) && Number.isFinite(point.lng) ? point : null;
}
function routeKm(depot, stops) {
    if (!depot || stops.length === 0) {
        return null;
    }
    let total = 0;
    let from = depot;
    for (const stop of stops) {
        const to = { lat: Number(stop.lat), lng: Number(stop.lng) };
        total += distanceKm(from, to);
        from = to;
    }
    return Math.round(total * 10) / 10;
}
//# sourceMappingURL=day.service.js.map