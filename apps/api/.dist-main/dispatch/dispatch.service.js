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
import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { t } from '@zk/i18n';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { MAPS, STORAGE, WHATSAPP } from '../providers/tokens.js';
import { loadOutByProduct } from '../inventory/balance.js';
import { NotifyService } from '../notify/notify.service.js';
import { WhatsAppUpdates } from '../whatsapp/updates.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { manifestPdf } from './manifest-pdf.js';
import { autoAssign, orderStops, pouchTotals } from './route-order.js';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function asDate(iso) {
    return new Date(`${iso}T00:00:00.000Z`);
}
function iso(value) {
    return value.toISOString().slice(0, 10);
}
function numberOf(value) {
    return Number(value.toString());
}
function pointOf(value) {
    if (typeof value !== 'object' || value === null) {
        return null;
    }
    const record = value;
    const lat = Number(record.lat);
    const lng = Number(record.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return null;
    }
    return { lat, lng };
}
let DispatchService = class DispatchService {
    prisma;
    maps;
    storage;
    whatsapp;
    wallet;
    rewards;
    notify;
    updates;
    constructor(prisma, maps, storage, whatsapp, wallet, rewards, notify, updates) {
        this.prisma = prisma;
        this.maps = maps;
        this.storage = storage;
        this.whatsapp = whatsapp;
        this.wallet = wallet;
        this.rewards = rewards;
        this.notify = notify;
        this.updates = updates;
    }
    async board(date, slot) {
        const [deliveries, riders, routes] = await Promise.all([
            this.prisma.delivery.findMany({
                where: { date: asDate(date), slot, status: { not: 'SKIPPED' } },
                include: {
                    zone: true,
                    rider: true,
                    subscription: { include: { customer: true, address: true, product: true } },
                },
                orderBy: { zoneId: 'asc' },
            }),
            this.prisma.rider.findMany({ where: { active: true }, include: { zones: true }, orderBy: { name: 'asc' } }),
            this.prisma.route.findMany({
                where: { date: asDate(date), slot },
                include: {
                    rider: true,
                    manifest: true,
                    stops: { orderBy: { position: 'asc' }, include: { delivery: { include: { subscription: { include: { customer: true, address: true, product: true } } } } } },
                },
            }),
        ]);
        const zones = new Map();
        for (const delivery of deliveries) {
            zones.set(delivery.zoneId, { id: delivery.zone.id, name: delivery.zone.name });
        }
        const cards = deliveries.map((delivery) => ({
            id: delivery.id,
            zoneId: delivery.zoneId,
            customer: delivery.subscription.customer.name,
            address: delivery.subscription.address.text,
            qty: delivery.qty,
            unit: delivery.subscription.product.unit,
            product: delivery.subscription.product.name,
            status: String(delivery.status),
            riderId: delivery.riderId,
        }));
        return {
            date,
            slot,
            totals: pouchTotals(deliveries.map((delivery) => ({
                productId: delivery.subscription.productId,
                name: delivery.subscription.product.name,
                unit: delivery.subscription.product.unit,
                qty: delivery.qty,
                status: delivery.status,
            }))),
            zones: [...zones.values()]
                .sort((left, right) => left.name.localeCompare(right.name))
                .map((zone) => ({
                ...zone,
                unassigned: cards.filter((card) => card.zoneId === zone.id && !card.riderId),
                riders: riders
                    .filter((rider) => rider.zones.some((item) => item.id === zone.id))
                    .map((rider) => {
                    const assigned = cards.filter((card) => card.zoneId === zone.id && card.riderId === rider.id);
                    return {
                        id: rider.id,
                        name: rider.name,
                        phone: rider.phone,
                        pouches: assigned.reduce((sum, card) => sum + card.qty, 0),
                        deliveries: assigned,
                    };
                }),
            })),
            routes: routes.map((route) => ({
                id: route.id,
                riderName: route.rider.name,
                totalQty: route.stops.reduce((sum, stop) => sum + stop.delivery.qty, 0),
                stops: route.stops.map((stop) => ({
                    id: stop.id,
                    position: stop.position,
                    customer: stop.delivery.subscription.customer.name,
                    address: stop.delivery.subscription.address.text,
                    qty: stop.delivery.qty,
                    unit: stop.delivery.subscription.product.unit,
                    status: String(stop.delivery.status),
                    reason: stop.delivery.failureReason,
                })),
            })),
        };
    }
    async auto(date, slot) {
        const [deliveries, riders] = await Promise.all([
            this.prisma.delivery.findMany({ where: { date: asDate(date), slot }, select: { id: true, zoneId: true, qty: true, riderId: true, status: true } }),
            this.prisma.rider.findMany({ where: { active: true }, include: { zones: { select: { id: true } } } }),
        ]);
        const updates = autoAssign(deliveries, riders.map((rider) => ({ id: rider.id, zoneIds: rider.zones.map((zone) => zone.id) })));
        await this.prisma.$transaction(updates.map((update) => this.prisma.delivery.update({ where: { id: update.id }, data: { riderId: update.riderId } })));
        return { assigned: updates.length };
    }
    async build(date, slot) {
        const depot = await this.depot();
        const deliveries = await this.prisma.delivery.findMany({
            where: { date: asDate(date), slot, status: 'SCHEDULED', riderId: { not: null } },
            include: { rider: true, subscription: { include: { customer: true, address: true, product: true } } },
        });
        const byRider = new Map();
        for (const delivery of deliveries) {
            if (!delivery.riderId) {
                continue;
            }
            const group = byRider.get(delivery.riderId) ?? [];
            group.push(delivery);
            byRider.set(delivery.riderId, group);
        }
        let routes = 0;
        let stops = 0;
        for (const [riderId, group] of byRider) {
            const added = await this.buildRider(date, slot, riderId, group, depot);
            if (added > 0) {
                routes += 1;
                stops += added;
            }
        }
        return { routes, stops };
    }
    async markStop(stopId, status, reason, deliveredQty, 
    /** The rider app tells the customer itself, once the proof is saved. */
    tell = true) {
        if (status === 'FAILED' && (!reason || reason.trim().length === 0)) {
            throw new BadRequestException('A failed stop needs a reason');
        }
        const stop = await this.prisma.routeStop.findUnique({
            where: { id: stopId },
            include: { delivery: { include: { subscription: { include: { product: true } } } } },
        });
        if (!stop) {
            throw new NotFoundException('Stop not found');
        }
        if (stop.delivery.status !== 'OUT') {
            throw new BadRequestException('That stop is not out for delivery');
        }
        const planned = stop.delivery.qty;
        if (status === 'DELIVERED' && deliveredQty !== null && deliveredQty > planned) {
            throw new BadRequestException('Delivered quantity is too high');
        }
        const delivered = status === 'DELIVERED' ? (deliveredQty ?? planned) : 0;
        await this.wallet.applyDelivery({
            deliveryId: stop.deliveryId,
            customerId: stop.delivery.subscription.customerId,
            zoneId: stop.delivery.zoneId,
            status,
            reason: status === 'FAILED' ? (reason?.trim() ?? null) : null,
            plannedQty: planned,
            deliveredQty: delivered,
            unitPrice: stop.delivery.subscription.product.price,
        });
        if (delivered > 0) {
            await this.noteReward(stop.deliveryId, stop.delivery.subscription.customerId);
        }
        if (tell) {
            await this.tell(stop.delivery.subscription.customerId, stop.deliveryId, status);
        }
        return { id: stop.id, status };
    }
    async tell(customerId, deliveryId, status) {
        if (!this.notify) {
            return;
        }
        const updates = this.updates;
        const chat = updates ? () => (status === 'DELIVERED' ? updates.delivered(deliveryId) : updates.failed(deliveryId)) : undefined;
        try {
            await this.notify.sendEvent({ customerId, event: 'DELIVERY', detail: status, chat });
        }
        catch (error) {
            console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async noteReward(deliveryId, customerId) {
        try {
            await this.rewards.onDelivery(deliveryId, customerId);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'failed';
            console.error(`Delivery reward: ${message}`);
        }
    }
    async pdf(routeId) {
        const route = await this.prisma.route.findUnique({ where: { id: routeId }, include: { manifest: true, rider: true } });
        if (!route?.manifest) {
            throw new NotFoundException('Manifest not found');
        }
        const snapshot = route.manifest.snapshot;
        const lines = Array.isArray(snapshot) ? snapshot.filter((line) => typeof line === 'string') : [];
        return manifestPdf(lines.length > 0 ? lines : [`${route.rider.name} ${iso(route.date)} ${route.slot}`]);
    }
    async depot() {
        const row = await this.prisma.setting.findUnique({ where: { key: 'depot' } });
        const point = pointOf(row?.value);
        if (!point) {
            throw new BadRequestException('depot is not a point');
        }
        return point;
    }
    async buildRider(date, slot, riderId, group, depot) {
        const rider = group[0]?.rider;
        if (!rider) {
            return 0;
        }
        const points = group.map((delivery) => ({
            id: delivery.id,
            lat: numberOf(delivery.subscription.address.lat),
            lng: numberOf(delivery.subscription.address.lng),
        }));
        let optimised = null;
        try {
            optimised = await this.maps.optimiseRoute({
                origin: { lat: String(depot.lat), lng: String(depot.lng) },
                stops: points.map((point) => ({ id: point.id, lat: String(point.lat), lng: String(point.lng) })),
            });
        }
        catch (error) {
            if (!(error instanceof Error) || error.message !== 'not configured') {
                throw error;
            }
            optimised = null;
        }
        const order = orderStops(depot, points, optimised);
        const existing = await this.prisma.route.findFirst({
            where: { riderId, date: asDate(date), slot },
            include: { stops: { orderBy: { position: 'desc' }, take: 1 } },
        });
        const start = existing?.stops[0]?.position ?? 0;
        const route = existing ??
            (await this.prisma.route.create({
                data: { date: asDate(date), slot, riderId },
            }));
        await this.prisma.routeStop.createMany({
            data: order.map((deliveryId, index) => ({ routeId: route.id, position: start + index + 1, deliveryId })),
        });
        await this.prisma.delivery.updateMany({ where: { id: { in: order } }, data: { routeId: route.id, status: 'OUT' } });
        const loadOut = loadOutByProduct(group.map((delivery) => ({ productId: delivery.subscription.product.id, qty: delivery.qty })));
        if (loadOut.length > 0) {
            await this.prisma.stockMovement.createMany({
                data: loadOut.map((row) => ({ type: 'OUT_TO_ROUTE', productId: row.productId, qty: row.qty, date: asDate(date) })),
            });
        }
        const full = await this.prisma.routeStop.findMany({
            where: { routeId: route.id },
            orderBy: { position: 'asc' },
            include: { delivery: { include: { subscription: { include: { customer: true, address: true, product: true } } } } },
        });
        const slotLabel = t('en', slot === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening');
        const fullLines = [
            t('en', 'dispatch.manifest.brand'),
            t('en', 'dispatch.manifest.heading').replaceAll('{name}', rider.name).replaceAll('{date}', date).replaceAll('{slot}', slotLabel),
            t('en', 'dispatch.manifest.load').replaceAll('{qty}', String(full.reduce((sum, stop) => sum + stop.delivery.qty, 0))),
            '',
        ];
        for (const stop of full) {
            const address = stop.delivery.subscription.address;
            const map = `https://maps.google.com/maps?q=${numberOf(address.lat)},${numberOf(address.lng)}`;
            const note = address.instructions ? ` (${address.instructions})` : '';
            fullLines.push(t('en', 'dispatch.manifest.stop')
                .replaceAll('{position}', String(stop.position))
                .replaceAll('{name}', stop.delivery.subscription.customer.name)
                .replaceAll('{address}', address.text)
                .replaceAll('{note}', note));
            fullLines.push(t('en', 'dispatch.manifest.qty')
                .replaceAll('{qty}', String(stop.delivery.qty))
                .replaceAll('{unit}', stop.delivery.subscription.product.unit)
                .replaceAll('{map}', map));
        }
        await this.prisma.manifest.upsert({
            where: { routeId: route.id },
            create: { routeId: route.id, snapshot: fullLines },
            update: { snapshot: fullLines },
        });
        await this.storage.put({ key: `manifests/${route.id}.pdf`, body: manifestPdf(fullLines), contentType: 'application/pdf' });
        await this.whatsapp.sendText({ to: rider.phone, body: fullLines.join('\n') });
        return order.length;
    }
};
DispatchService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(MAPS)),
    __param(2, Inject(STORAGE)),
    __param(3, Inject(WHATSAPP)),
    __param(4, Inject(WalletService)),
    __param(5, Inject(RewardsService)),
    __param(6, Optional()),
    __param(6, Inject(NotifyService)),
    __param(7, Optional()),
    __param(7, Inject(WhatsAppUpdates)),
    __metadata("design:paramtypes", [PrismaClient, Object, Object, Object, WalletService,
        RewardsService,
        NotifyService,
        WhatsAppUpdates])
], DispatchService);
export { DispatchService };
export function todayIso(now = new Date()) {
    return businessDateIso(now);
}
export function parseDate(value, now = new Date()) {
    if (value === undefined || value.length === 0) {
        return todayIso(now);
    }
    if (!DATE.test(value)) {
        throw new BadRequestException('date: invalid');
    }
    return value;
}
//# sourceMappingURL=dispatch.service.js.map