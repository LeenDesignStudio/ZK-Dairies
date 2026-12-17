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
import { aging, cohortLines, dailyAmounts, creditLines, CREDIT_TYPES, deliveryLines, demandLines, methodTotals, productSales, rangeBounds, riderLines, stockLines, ticketLines, walletBalances, DEMAND_EXCLUDED, } from './metrics.js';
function isoDate(value) {
    return value.toISOString().slice(0, 10);
}
function daysBetween(from, to) {
    const start = Date.parse(`${from}T00:00:00.000Z`);
    const end = Date.parse(`${to}T00:00:00.000Z`);
    return Math.round((end - start) / 86_400_000);
}
function sum(table, key) {
    return table.rows.reduce((total, row) => {
        const value = row[key];
        return total + (typeof value === 'number' ? value : 0);
    }, 0);
}
function countNamed(table, metric) {
    const row = table.rows.find((item) => item.metric === metric);
    return typeof row?.count === 'number' ? row.count : 0;
}
function amountNamed(table, metric) {
    const row = table.rows.find((item) => item.metric === metric);
    return typeof row?.amount === 'number' ? row.amount : 0;
}
let ReportsService = class ReportsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async today(date) {
        const [deliveries, subscribers, revenue, aged, openTickets] = await Promise.all([
            this.table('deliveries', date, date),
            this.table('subscribers', date, date),
            this.table('revenue', date, date),
            this.table('aging', date, date),
            this.prisma.ticket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
        ]);
        return {
            date,
            delivered: sum(deliveries, 'delivered'),
            failed: sum(deliveries, 'failed'),
            missed: sum(deliveries, 'missed'),
            active: countNamed(subscribers, 'active'),
            invoiced: amountNamed(revenue, 'invoiced'),
            collected: amountNamed(revenue, 'collected'),
            outstanding: sum(aged, 'amount'),
            openTickets,
        };
    }
    async table(name, from, to) {
        const bounds = rangeBounds(from, to);
        if (name === 'deliveries') {
            return this.deliveries(bounds);
        }
        if (name === 'subscribers') {
            return this.subscribers(bounds);
        }
        if (name === 'revenue') {
            return this.revenue(bounds, from, to);
        }
        if (name === 'aging') {
            return this.aged(to, bounds.end);
        }
        if (name === 'reconciliation') {
            return this.reconciliation(bounds);
        }
        if (name === 'stock') {
            return this.stock(bounds);
        }
        if (name === 'tickets') {
            return this.tickets(bounds);
        }
        if (name === 'wallets') {
            return this.wallets(bounds);
        }
        if (name === 'topups') {
            return this.topups(bounds);
        }
        if (name === 'credits') {
            return this.credits(bounds);
        }
        if (name === 'cohorts') {
            return this.cohorts(bounds);
        }
        if (name === 'demand') {
            return this.demand(bounds);
        }
        if (name === 'performance') {
            return this.performance(bounds);
        }
        if (name === 'products') {
            return this.products(bounds);
        }
        if (name === 'collections') {
            return this.collections(bounds);
        }
        const unseen = name;
        return unseen;
    }
    async deliveries(bounds) {
        const [grouped, zones, riders] = await Promise.all([
            this.prisma.delivery.groupBy({
                by: ['zoneId', 'slot', 'riderId', 'status'],
                where: {
                    date: { gte: bounds.fromDate, lte: bounds.toDate },
                    status: { in: ['DELIVERED', 'FAILED', 'MISSED'] },
                },
                _count: { _all: true },
            }),
            this.prisma.zone.findMany({ select: { id: true, name: true } }),
            this.prisma.rider.findMany({ select: { id: true, name: true } }),
        ]);
        const zoneName = new Map(zones.map((zone) => [zone.id, zone.name]));
        const riderName = new Map(riders.map((rider) => [rider.id, rider.name]));
        const lines = deliveryLines(grouped.flatMap((row) => {
            if (row.status !== 'DELIVERED' && row.status !== 'FAILED' && row.status !== 'MISSED') {
                return [];
            }
            return [{
                    zone: zoneName.get(row.zoneId) ?? row.zoneId,
                    slot: row.slot,
                    rider: row.riderId === null ? 'Unassigned' : (riderName.get(row.riderId) ?? 'Unassigned'),
                    status: row.status,
                    count: row._count._all,
                }];
        }));
        return {
            columns: [
                { key: 'zone', kind: 'text' },
                { key: 'slot', kind: 'text' },
                { key: 'rider', kind: 'text' },
                { key: 'delivered', kind: 'number' },
                { key: 'failed', kind: 'number' },
                { key: 'missed', kind: 'number' },
            ],
            rows: lines,
        };
    }
    async subscribers(bounds) {
        const [active, paused, created, cancelled] = await Promise.all([
            this.prisma.subscription.count({ where: { status: 'ACTIVE' } }),
            this.prisma.subscription.count({ where: { status: 'PAUSED' } }),
            this.prisma.subscription.count({ where: { startDate: { gte: bounds.fromDate, lte: bounds.toDate } } }),
            this.prisma.subscriptionChange.count({
                where: { status: 'CANCELLED', createdAt: { gte: bounds.start, lt: bounds.end } },
            }),
        ]);
        return {
            columns: [
                { key: 'metric', kind: 'text' },
                { key: 'count', kind: 'number' },
            ],
            rows: [
                { metric: 'active', count: active },
                { metric: 'paused', count: paused },
                { metric: 'new', count: created },
                { metric: 'cancelled', count: cancelled },
            ],
        };
    }
    async revenue(bounds, from, to) {
        const [invoiced, collected, payments] = await Promise.all([
            this.prisma.invoice.aggregate({
                where: { status: { in: ['ISSUED', 'PAID'] }, issuedAt: { gte: bounds.start, lt: bounds.end } },
                _sum: { total: true },
            }),
            this.prisma.payment.aggregate({
                where: { status: 'CONFIRMED', createdAt: { gte: bounds.start, lt: bounds.end } },
                _sum: { amount: true },
            }),
            this.prisma.payment.findMany({
                where: { status: 'CONFIRMED', createdAt: { gte: bounds.start, lt: bounds.end } },
                select: { amount: true, createdAt: true },
            }),
        ]);
        return {
            columns: [
                { key: 'metric', kind: 'text' },
                { key: 'amount', kind: 'money' },
            ],
            rows: [
                { metric: 'invoiced', amount: invoiced._sum.total ?? 0 },
                { metric: 'collected', amount: collected._sum.amount ?? 0 },
            ],
            days: dailyAmounts(payments.map((payment) => ({ date: businessDateIso(payment.createdAt), amount: payment.amount })), from, to),
        };
    }
    async aged(to, end) {
        const invoices = await this.prisma.invoice.findMany({
            where: {
                kind: 'INVOICE',
                status: { in: ['ISSUED', 'PAID'] },
                carriedAt: null,
                issuedAt: { not: null, lt: end },
            },
            select: {
                total: true,
                issuedAt: true,
                payments: { where: { status: 'CONFIRMED' }, select: { amount: true } },
            },
        });
        const rows = aging(invoices.flatMap((invoice) => {
            if (invoice.issuedAt === null) {
                return [];
            }
            const paid = invoice.payments.reduce((total, payment) => total + payment.amount, 0);
            return [{ days: daysBetween(businessDateIso(invoice.issuedAt), to), remaining: invoice.total - paid }];
        }));
        return {
            columns: [
                { key: 'bucket', kind: 'text' },
                { key: 'count', kind: 'number' },
                { key: 'amount', kind: 'money' },
            ],
            rows,
        };
    }
    async reconciliation(bounds) {
        const days = await this.prisma.reconciliationDay.findMany({
            where: { date: { gte: bounds.fromDate, lte: bounds.toDate } },
            include: { rider: { select: { name: true } } },
            orderBy: [{ date: 'asc' }, { rider: { name: 'asc' } }],
        });
        return {
            columns: [
                { key: 'date', kind: 'text' },
                { key: 'rider', kind: 'text' },
                { key: 'expected', kind: 'money' },
                { key: 'collected', kind: 'money' },
                { key: 'handed', kind: 'money' },
                { key: 'variance', kind: 'money' },
                { key: 'closed', kind: 'text' },
            ],
            rows: days.map((day) => ({
                date: isoDate(day.date),
                rider: day.rider.name,
                expected: day.expectedAmount,
                collected: day.collectedAmount,
                handed: day.handedAmount,
                variance: day.variance,
                closed: day.closedAt === null ? 'no' : 'yes',
            })),
        };
    }
    async stock(bounds) {
        const [grouped, products] = await Promise.all([
            this.prisma.stockMovement.groupBy({
                by: ['productId', 'type'],
                where: { date: { gte: bounds.fromDate, lte: bounds.toDate } },
                _sum: { qty: true },
            }),
            this.prisma.product.findMany({ select: { id: true, name: true } }),
        ]);
        const names = new Map(products.map((product) => [product.id, product.name]));
        const lines = stockLines(grouped.flatMap((row) => {
            if (row.type !== 'IN' && row.type !== 'OUT_TO_ROUTE' && row.type !== 'RETURN' && row.type !== 'WASTE') {
                return [];
            }
            return [{ product: names.get(row.productId) ?? row.productId, type: row.type, qty: row._sum.qty ?? 0 }];
        }));
        return {
            columns: [
                { key: 'product', kind: 'text' },
                { key: 'received', kind: 'number' },
                { key: 'loaded', kind: 'number' },
                { key: 'returned', kind: 'number' },
                { key: 'waste', kind: 'number' },
            ],
            rows: lines,
        };
    }
    async tickets(bounds) {
        const [opened, resolved] = await Promise.all([
            this.prisma.ticket.groupBy({
                by: ['category'],
                where: { createdAt: { gte: bounds.start, lt: bounds.end } },
                _count: { _all: true },
            }),
            this.prisma.ticket.findMany({
                where: { status: { in: ['RESOLVED', 'CLOSED'] }, updatedAt: { gte: bounds.start, lt: bounds.end } },
                select: { category: true, createdAt: true, updatedAt: true },
            }),
        ]);
        const lines = ticketLines(opened.map((row) => ({ category: row.category, count: row._count._all })), resolved.map((row) => ({
            category: row.category,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        })));
        return {
            columns: [
                { key: 'category', kind: 'text' },
                { key: 'opened', kind: 'number' },
                { key: 'resolved', kind: 'number' },
                { key: 'hours', kind: 'number' },
            ],
            rows: lines,
        };
    }
    async wallets(bounds) {
        const [wallets, grouped] = await Promise.all([
            this.prisma.wallet.findMany({ select: { id: true } }),
            this.prisma.ledgerEntry.groupBy({
                by: ['walletId'],
                where: { createdAt: { lt: bounds.end } },
                _sum: { amount: true },
            }),
        ]);
        const sums = new Map(grouped.map((row) => [row.walletId, row._sum.amount ?? 0]));
        return {
            columns: [
                { key: 'kind', kind: 'text' },
                { key: 'count', kind: 'number' },
                { key: 'amount', kind: 'money' },
            ],
            rows: walletBalances(wallets.map((wallet) => ({ balance: sums.get(wallet.id) ?? 0 }))),
        };
    }
    async topups(bounds) {
        const grouped = await this.prisma.topUp.groupBy({
            by: ['gateway'],
            where: { status: 'CONFIRMED', updatedAt: { gte: bounds.start, lt: bounds.end } },
            _count: { _all: true },
            _sum: { amount: true },
        });
        return this.methods(methodTotals(grouped.map((row) => ({
            method: row.gateway,
            count: row._count._all,
            amount: row._sum.amount ?? 0,
        }))));
    }
    async credits(bounds) {
        const grouped = await this.prisma.ledgerEntry.groupBy({
            by: ['type'],
            where: { type: { in: [...CREDIT_TYPES] }, createdAt: { gte: bounds.start, lt: bounds.end } },
            _count: { _all: true },
            _sum: { amount: true },
        });
        return {
            columns: [
                { key: 'type', kind: 'text' },
                { key: 'count', kind: 'number' },
                { key: 'amount', kind: 'money' },
            ],
            rows: creditLines(grouped.map((row) => ({ type: row.type, count: row._count._all, amount: row._sum.amount ?? 0 }))),
        };
    }
    async cohorts(bounds) {
        const subscriptions = await this.prisma.subscription.findMany({
            where: { startDate: { gte: bounds.fromDate, lte: bounds.toDate } },
            select: { startDate: true, status: true },
        });
        return {
            columns: [
                { key: 'cohort', kind: 'text' },
                { key: 'started', kind: 'number' },
                { key: 'active', kind: 'number' },
                { key: 'cancelled', kind: 'number' },
                { key: 'retained', kind: 'number' },
            ],
            rows: cohortLines(subscriptions.flatMap((row) => {
                if (!isCohortStatus(row.status)) {
                    return [];
                }
                return [{ month: isoDate(row.startDate).slice(0, 7), status: row.status }];
            })),
        };
    }
    async demand(bounds) {
        const [grouped, zones] = await Promise.all([
            this.prisma.delivery.groupBy({
                by: ['zoneId', 'slot', 'status'],
                where: { date: { gte: bounds.fromDate, lte: bounds.toDate }, status: { not: DEMAND_EXCLUDED } },
                _sum: { qty: true },
            }),
            this.prisma.zone.findMany({ select: { id: true, name: true } }),
        ]);
        const names = new Map(zones.map((zone) => [zone.id, zone.name]));
        return {
            columns: [
                { key: 'zone', kind: 'text' },
                { key: 'slot', kind: 'text' },
                { key: 'demand', kind: 'number' },
                { key: 'delivered', kind: 'number' },
            ],
            rows: demandLines(grouped.map((row) => {
                const qty = row._sum.qty ?? 0;
                return {
                    zone: names.get(row.zoneId) ?? row.zoneId,
                    slot: row.slot,
                    qty,
                    delivered: row.status === 'DELIVERED' ? qty : 0,
                };
            })),
        };
    }
    async performance(bounds) {
        const stops = await this.prisma.delivery.findMany({
            where: {
                date: { gte: bounds.fromDate, lte: bounds.toDate },
                riderId: { not: null },
                status: { in: ['DELIVERED', 'FAILED', 'MISSED'] },
            },
            select: {
                status: true,
                slot: true,
                date: true,
                updatedAt: true,
                rider: { select: { name: true } },
                proof: { select: { createdAt: true } },
                rating: { select: { stars: true } },
            },
        });
        return {
            columns: [
                { key: 'rider', kind: 'text' },
                { key: 'completed', kind: 'number' },
                { key: 'onTime', kind: 'number' },
                { key: 'rating', kind: 'number' },
                { key: 'minutes', kind: 'number' },
            ],
            rows: riderLines(stops.flatMap((stop) => {
                if (stop.rider === null || !isStopStatus(stop.status)) {
                    return [];
                }
                const completedAt = stop.proof?.createdAt ?? (stop.status === 'DELIVERED' ? stop.updatedAt : null);
                return [{
                        rider: stop.rider.name,
                        status: stop.status,
                        slot: stop.slot,
                        date: isoDate(stop.date),
                        completedAt: completedAt === null ? null : completedAt.toISOString(),
                        stars: stop.rating?.stars ?? null,
                    }];
            })),
        };
    }
    async products(bounds) {
        const [invoices, orders] = await Promise.all([
            this.prisma.invoiceLine.findMany({
                where: {
                    invoice: {
                        kind: 'INVOICE',
                        status: { in: ['ISSUED', 'PAID'] },
                        issuedAt: { gte: bounds.start, lt: bounds.end },
                    },
                },
                select: { qty: true, amount: true, description: true, product: { select: { name: true, addon: true } } },
            }),
            this.prisma.orderLine.findMany({
                where: {
                    order: {
                        status: { in: ['CONFIRMED', 'FULFILLED'] },
                        date: { gte: bounds.fromDate, lte: bounds.toDate },
                    },
                },
                select: { qty: true, amount: true, product: { select: { name: true, addon: true } } },
            }),
        ]);
        return {
            columns: [
                { key: 'product', kind: 'text' },
                { key: 'addon', kind: 'text' },
                { key: 'qty', kind: 'number' },
                { key: 'amount', kind: 'money' },
            ],
            rows: productSales([
                ...invoices.map((line) => ({
                    product: line.product?.name ?? line.description,
                    addon: line.product?.addon ?? false,
                    qty: line.qty,
                    amount: line.amount,
                })),
                ...orders.map((line) => ({
                    product: line.product.name,
                    addon: line.product.addon,
                    qty: line.qty,
                    amount: line.amount,
                })),
            ]),
        };
    }
    async collections(bounds) {
        const grouped = await this.prisma.payment.groupBy({
            by: ['method'],
            where: { status: 'CONFIRMED', createdAt: { gte: bounds.start, lt: bounds.end } },
            _count: { _all: true },
            _sum: { amount: true },
        });
        return this.methods(methodTotals(grouped.map((row) => ({
            method: row.method,
            count: row._count._all,
            amount: row._sum.amount ?? 0,
        }))));
    }
    methods(rows) {
        return {
            columns: [
                { key: 'method', kind: 'text' },
                { key: 'count', kind: 'number' },
                { key: 'amount', kind: 'money' },
            ],
            rows,
        };
    }
};
ReportsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], ReportsService);
export { ReportsService };
function isCohortStatus(status) {
    return status === 'ACTIVE' || status === 'PAUSED' || status === 'CANCELLED';
}
function isStopStatus(status) {
    return status === 'DELIVERED' || status === 'FAILED' || status === 'MISSED';
}
//# sourceMappingURL=reports.service.js.map