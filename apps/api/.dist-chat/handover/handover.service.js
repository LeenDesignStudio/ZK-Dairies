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
import { handoverFile } from './export.js';
function day(value) {
    return value.toISOString().slice(0, 10);
}
function stamp(value) {
    return value.toISOString();
}
let HandoverService = class HandoverService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async exportBooks(now = new Date()) {
        const [zones, products, customers, addresses, subscriptions, riders, deliveries, invoices, payments, wallets, ledger, topUps] = await Promise.all([
            this.prisma.zone.findMany({ orderBy: { name: 'asc' } }),
            this.prisma.product.findMany({ orderBy: { name: 'asc' } }),
            this.prisma.customer.findMany({
                orderBy: { name: 'asc' },
                select: { id: true, name: true, phone: true, language: true, status: true, whatsappOptIn: true },
            }),
            this.prisma.address.findMany({
                orderBy: { id: 'asc' },
                select: { id: true, customerId: true, label: true, text: true, lat: true, lng: true, zoneId: true, instructions: true },
            }),
            this.prisma.subscription.findMany({
                orderBy: { id: 'asc' },
                select: {
                    id: true,
                    customerId: true,
                    addressId: true,
                    productId: true,
                    qtyPerDay: true,
                    slot: true,
                    startDate: true,
                    status: true,
                },
            }),
            this.prisma.rider.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, phone: true, active: true } }),
            this.prisma.delivery.findMany({
                orderBy: { date: 'asc' },
                select: {
                    id: true,
                    subscriptionId: true,
                    date: true,
                    slot: true,
                    qty: true,
                    status: true,
                    zoneId: true,
                    riderId: true,
                    unitPrice: true,
                },
            }),
            this.prisma.invoice.findMany({
                orderBy: { createdAt: 'asc' },
                select: {
                    id: true,
                    customerId: true,
                    periodStart: true,
                    periodEnd: true,
                    total: true,
                    status: true,
                    kind: true,
                    carryForward: true,
                    issuedAt: true,
                },
            }),
            this.prisma.payment.findMany({
                orderBy: { createdAt: 'asc' },
                select: { id: true, customerId: true, invoiceId: true, method: true, amount: true, reference: true, status: true, createdAt: true },
            }),
            this.prisma.wallet.findMany({
                orderBy: { id: 'asc' },
                select: { id: true, customerId: true, balance: true, minBalance: true, creditLimit: true, status: true },
            }),
            this.prisma.ledgerEntry.findMany({
                orderBy: { createdAt: 'asc' },
                select: {
                    id: true,
                    amount: true,
                    type: true,
                    refType: true,
                    refId: true,
                    createdAt: true,
                    wallet: { select: { customerId: true } },
                },
            }),
            this.prisma.topUp.findMany({
                orderBy: { createdAt: 'asc' },
                select: {
                    id: true,
                    amount: true,
                    gateway: true,
                    status: true,
                    createdAt: true,
                    wallet: { select: { customerId: true } },
                },
            }),
        ]);
        return handoverFile({
            exportedAt: stamp(now),
            zones: zones.map((zone) => ({
                id: zone.id,
                name: zone.name,
                active: zone.active,
                slots: zone.slots,
                minBalance: zone.minBalance,
                polygon: zone.polygon,
            })),
            products: products.map((product) => ({
                id: product.id,
                name: product.name,
                unit: product.unit,
                price: product.price,
                active: product.active,
                addon: product.addon,
            })),
            customers,
            addresses: addresses.map((address) => ({
                id: address.id,
                customerId: address.customerId,
                label: address.label,
                text: address.text,
                lat: address.lat.toString(),
                lng: address.lng.toString(),
                zoneId: address.zoneId,
                instructions: address.instructions,
            })),
            subscriptions: subscriptions.map((subscription) => ({
                ...subscription,
                startDate: day(subscription.startDate),
            })),
            riders,
            deliveries: deliveries.map((delivery) => ({ ...delivery, date: day(delivery.date) })),
            invoices: invoices.map((invoice) => ({
                ...invoice,
                periodStart: day(invoice.periodStart),
                periodEnd: day(invoice.periodEnd),
                issuedAt: invoice.issuedAt ? stamp(invoice.issuedAt) : null,
            })),
            payments: payments.map((payment) => ({ ...payment, createdAt: stamp(payment.createdAt) })),
            wallets,
            ledger: ledger.map((entry) => ({
                id: entry.id,
                customerId: entry.wallet.customerId,
                amount: entry.amount,
                type: entry.type,
                refType: entry.refType,
                refId: entry.refId,
                createdAt: stamp(entry.createdAt),
            })),
            topUps: topUps.map((topUp) => ({
                id: topUp.id,
                customerId: topUp.wallet.customerId,
                amount: topUp.amount,
                gateway: topUp.gateway,
                status: topUp.status,
                createdAt: stamp(topUp.createdAt),
            })),
        });
    }
};
HandoverService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], HandoverService);
export { HandoverService };
//# sourceMappingURL=handover.service.js.map