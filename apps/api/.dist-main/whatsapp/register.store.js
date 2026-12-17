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
import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isDuplicateError } from './store.js';
import { addressLine, DuplicateSubmission } from './register.js';
import { slotSettings } from '../schedule/closures.js';
function payload(value) {
    return value;
}
let PrismaRegistrationStore = class PrismaRegistrationStore {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async zones() {
        const rows = await this.prisma.zone.findMany();
        return rows.map((zone) => ({
            id: zone.id,
            name: zone.name,
            active: zone.active,
            slots: zone.slots,
            polygon: zone.polygon,
        }));
    }
    async products() {
        const rows = await this.prisma.product.findMany({ where: { active: true, addon: false }, orderBy: { name: 'asc' } });
        return rows.map((product) => ({
            id: product.id,
            name: product.name,
            unit: product.unit,
            price: product.price,
            active: product.active,
        }));
    }
    async cutoff(slot) {
        const key = slot === 'MORNING' ? 'cutoff.morning' : 'cutoff.evening';
        const row = await this.prisma.setting.findUnique({ where: { key } });
        if (!row || typeof row.value !== 'string') {
            throw new Error(`${key} is not a time`);
        }
        return row.value;
    }
    async hasSubscription(phone) {
        const customer = await this.prisma.customer.findUnique({
            where: { phone },
            include: { subscriptions: { where: { status: { in: ['ACTIVE', 'PAUSED'] } }, take: 1 } },
        });
        return (customer?.subscriptions.length ?? 0) > 0;
    }
    async submissionExists(token) {
        const row = await this.prisma.flowSubmission.findUnique({ where: { token } });
        return row !== null;
    }
    async language(phone) {
        const customer = await this.prisma.customer.findUnique({ where: { phone }, select: { language: true } });
        return customer?.language ?? 'EN';
    }
    async noteSeen(input) {
        try {
            await this.prisma.flowSubmission.create({
                data: { phone: input.phone, token: input.token, payload: payload(input.raw) },
            });
        }
        catch (error) {
            if (isDuplicateError(error)) {
                throw new DuplicateSubmission();
            }
            throw error;
        }
    }
    async saveSubscribed(input) {
        try {
            const hours = await slotSettings(this.prisma);
            return await this.prisma.$transaction(async (tx) => {
                await tx.flowSubmission.create({
                    data: { phone: input.phone, token: input.token, payload: payload(input.raw) },
                });
                const customer = await tx.customer.upsert({
                    where: { phone: input.phone },
                    create: { name: input.name, phone: input.phone, whatsappOptIn: true, language: 'EN', status: 'ACTIVE' },
                    update: { name: input.name, whatsappOptIn: true, status: 'ACTIVE' },
                });
                await tx.wallet.upsert({
                    where: { customerId: customer.id },
                    create: { id: `wal_${customer.id}`, customerId: customer.id, balance: 0 },
                    update: {},
                });
                const existing = await tx.subscription.findFirst({
                    where: { customerId: customer.id, status: 'ACTIVE' },
                });
                if (existing) {
                    throw new DuplicateSubmission();
                }
                // Staff still see where this customer came from.
                await tx.lead.updateMany({ where: { phone: input.phone }, data: { status: 'CONVERTED', customerId: customer.id } });
                const hasDefault = (await tx.address.count({ where: { customerId: customer.id, isDefault: true } })) > 0;
                const address = await tx.address.create({
                    data: {
                        customerId: customer.id,
                        label: 'Home',
                        text: addressLine(input),
                        instructions: input.instructions ?? null,
                        isDefault: !hasDefault,
                        lat: input.lat,
                        lng: input.lng,
                        zoneId: input.zoneId,
                    },
                });
                const subscription = await tx.subscription.create({
                    data: {
                        customerId: customer.id,
                        addressId: address.id,
                        productId: input.productId,
                        qtyPerDay: input.qtyPerDay,
                        slot: input.slot,
                        days: input.days,
                        startDate: new Date(`${input.startDate}T00:00:00.000Z`),
                        status: 'ACTIVE',
                    },
                });
                await tx.delivery.create({
                    data: {
                        subscriptionId: subscription.id,
                        date: new Date(`${input.firstDay}T00:00:00.000Z`),
                        slot: input.slot,
                        zoneId: input.zoneId,
                        qty: input.qtyPerDay,
                        status: 'SCHEDULED',
                    },
                });
                return { customerId: customer.id, subscriptionId: subscription.id, hours };
            });
        }
        catch (error) {
            if (isDuplicateError(error) || error instanceof DuplicateSubmission) {
                throw new DuplicateSubmission();
            }
            throw error;
        }
    }
    async saveLead(input) {
        try {
            return await this.prisma.$transaction(async (tx) => {
                await tx.flowSubmission.create({
                    data: { phone: input.phone, token: input.token, payload: payload(input.raw) },
                });
                const data = {
                    name: input.name,
                    addressText: addressLine(input),
                    area: input.area,
                    lat: input.lat,
                    lng: input.lng,
                    status: 'OUT_OF_ZONE',
                    flowToken: input.token,
                    wantedQty: input.qtyPerDay,
                    wantedUnit: input.unit,
                    wantedSlot: input.slot,
                };
                const lead = await tx.lead.upsert({ where: { phone: input.phone }, create: { phone: input.phone, ...data }, update: data });
                return { leadId: lead.id };
            });
        }
        catch (error) {
            if (isDuplicateError(error)) {
                throw new DuplicateSubmission();
            }
            throw error;
        }
    }
};
PrismaRegistrationStore = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], PrismaRegistrationStore);
export { PrismaRegistrationStore };
//# sourceMappingURL=register.store.js.map