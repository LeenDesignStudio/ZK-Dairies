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
import { businessDateIso } from '@zk/shared';
import { balanceDue } from './balance.js';
import { daysBetween, filterPeople, personStatus } from './list.js';
const OVERDUE_DAYS = 7;
let CustomerListService = class CustomerListService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async page(filter, page, size, now = new Date()) {
        const [people, zones] = await Promise.all([
            this.people(now),
            this.prisma.zone.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        const rows = filterPeople(people, filter);
        const count = (...status) => people.filter((row) => status.includes(row.status)).length;
        return {
            rows: rows.slice((page - 1) * size, page * size),
            total: rows.length,
            page,
            size,
            counts: { active: count('ACTIVE', 'NEW', 'OVERDUE'), paused: count('PAUSED'), leads: count('LEAD') },
            zones,
        };
    }
    async people(now) {
        const today = businessDateIso(now);
        const [customers, leads] = await Promise.all([
            this.prisma.customer.findMany({
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    name: true,
                    phone: true,
                    createdAt: true,
                    addresses: { select: { text: true, zoneId: true, zone: { select: { name: true } } }, orderBy: { isDefault: 'desc' }, take: 1 },
                    subscriptions: {
                        select: {
                            status: true,
                            qtyPerDay: true,
                            slot: true,
                            product: { select: { unit: true } },
                            address: { select: { text: true, zoneId: true, zone: { select: { name: true } } } },
                        },
                        orderBy: { updatedAt: 'desc' },
                    },
                    invoices: { select: { id: true, status: true, total: true, kind: true, issuedAt: true, carriedAt: true } },
                    payments: { select: { status: true, amount: true, invoiceId: true } },
                },
            }),
            this.prisma.lead.findMany({ where: { status: { in: ['OUT_OF_ZONE', 'CONTACTED'] } }, orderBy: { createdAt: 'desc' } }),
        ]);
        const people = customers.map((customer) => {
            const plans = customer.subscriptions;
            const plan = plans.find((row) => row.status === 'ACTIVE') ?? plans.find((row) => row.status === 'PAUSED') ?? null;
            const place = plan?.address ?? customer.addresses[0] ?? null;
            const balance = balanceDue(customer.invoices.map((row) => ({ id: row.id, status: row.status, total: row.total, carried: row.carriedAt !== null })), customer.payments);
            const since = businessDateIso(customer.createdAt);
            return {
                id: customer.id,
                name: customer.name,
                phone: customer.phone,
                address: place?.text ?? '',
                zoneId: place?.zoneId ?? null,
                zone: place?.zone.name ?? '',
                plan: plan ? { qty: plan.qtyPerDay, unit: plan.product.unit, slot: plan.slot } : null,
                balance,
                since,
                status: personStatus({
                    plan: plan?.status ?? null,
                    overdue: balance > 0 &&
                        customer.invoices.some((row) => row.kind === 'INVOICE' &&
                            row.status === 'ISSUED' &&
                            row.carriedAt === null &&
                            row.issuedAt !== null &&
                            daysBetween(businessDateIso(row.issuedAt), today) >= OVERDUE_DAYS),
                    since,
                    today,
                }),
            };
        });
        const known = new Set(people.filter((row) => row.plan !== null).map((row) => row.phone));
        const waiting = leads
            .filter((lead) => !known.has(lead.phone))
            .map((lead) => ({
            id: lead.id,
            name: lead.name,
            phone: lead.phone,
            address: lead.addressText,
            zoneId: null,
            zone: lead.area,
            plan: null,
            balance: 0,
            since: businessDateIso(lead.createdAt),
            status: 'LEAD',
        }));
        return [...people, ...waiting].sort((a, b) => b.since.localeCompare(a.since));
    }
};
CustomerListService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], CustomerListService);
export { CustomerListService };
//# sourceMappingURL=list.service.js.map