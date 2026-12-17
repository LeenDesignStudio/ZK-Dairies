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
import { toCsv } from '../reports/sheet.js';
import { auditChanges } from './describe.js';
const PAGE = 50;
const EXPORT_LIMIT = 5000;
const withActor = {
    actor: { select: { name: true, roles: { select: { role: { select: { code: true } } } } } },
};
let AuditService = class AuditService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async page(query, page) {
        const where = await this.where(query);
        const [rows, total, users] = await Promise.all([
            this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE, include: withActor }),
            this.prisma.auditLog.count({ where }),
            this.prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        return { rows: await this.describe(rows), total, page, size: PAGE, users };
    }
    async exportCsv(query) {
        const rows = await this.describe(await this.prisma.auditLog.findMany({
            where: await this.where(query),
            orderBy: { createdAt: 'desc' },
            take: EXPORT_LIMIT,
            include: withActor,
        }));
        return {
            csv: toCsv(['time', 'user', 'role', 'action', 'record', 'record id', 'change', 'ip'], rows.map((row) => [
                row.createdAt,
                row.actorName ?? '',
                row.role ?? '',
                row.action,
                row.label ? `${row.entity} ${row.label}` : row.entity,
                row.entityId,
                row.changes.map((change) => `${change.key}: ${change.from === null ? '' : `${change.from} > `}${change.to ?? ''}`).join('; '),
                row.ip ?? '',
            ])),
        };
    }
    async where(query) {
        const text = query.q?.trim();
        const numbered = text ? await this.byNumber(text) : [];
        return {
            // Signing in again by itself every few minutes is not staff activity.
            NOT: { entity: 'auth', entityId: 'refresh' },
            ...(query.userId ? { actorId: query.userId } : {}),
            ...(query.method ? { action: { startsWith: query.method } } : {}),
            ...(query.from || query.to
                ? {
                    createdAt: {
                        ...(query.from ? { gte: new Date(`${query.from}T00:00:00+05:00`) } : {}),
                        ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999+05:00`) } : {}),
                    },
                }
                : {}),
            ...(text
                ? {
                    OR: [
                        { entity: { contains: text, mode: 'insensitive' } },
                        { entityId: { contains: text } },
                        { action: { contains: text, mode: 'insensitive' } },
                        { actor: { name: { contains: text, mode: 'insensitive' } } },
                        ...(numbered.length > 0 ? [{ entityId: { in: numbered } }] : []),
                    ],
                }
                : {}),
        };
    }
    /** T-12, INV-12 and PM-12 find the record behind the number. */
    async byNumber(text) {
        const match = /^#?(T|INV|CN|PM)-?0*(\d{1,9})$/i.exec(text);
        if (!match?.[1] || !match[2]) {
            return [];
        }
        const where = { number: Number(match[2]) };
        const select = { id: true };
        const kind = match[1].toUpperCase();
        const found = kind === 'T'
            ? await this.prisma.ticket.findMany({ where, select })
            : kind === 'PM'
                ? await this.prisma.payment.findMany({ where, select })
                : await this.prisma.invoice.findMany({ where, select });
        return found.map((row) => row.id);
    }
    async describe(rows) {
        const labels = await this.labels([...new Set(rows.map((row) => row.entityId))]);
        return rows.map((row) => {
            const after = row.after;
            const failed = typeof after === 'object' && after !== null && 'error' in after;
            return {
                id: row.id,
                actorId: row.actorId,
                actorName: row.actor?.name ?? null,
                role: row.actor?.roles[0]?.role.code ?? null,
                action: row.action,
                entity: row.entity,
                entityId: row.entityId,
                label: labels.get(row.entityId) ?? null,
                changes: auditChanges(row.before, after),
                failed,
                before: row.before,
                after,
                ip: row.ip,
                userAgent: row.userAgent,
                createdAt: row.createdAt.toISOString(),
            };
        });
    }
    async labels(ids) {
        const where = { id: { in: ids } };
        const numbered = { where, select: { id: true, number: true } };
        const named = { where, select: { id: true, name: true } };
        const [tickets, invoices, payments, customers, products, users, riders, zones, templates] = await Promise.all([
            this.prisma.ticket.findMany(numbered),
            this.prisma.invoice.findMany({ where, select: { id: true, number: true, kind: true } }),
            this.prisma.payment.findMany(numbered),
            this.prisma.customer.findMany(named),
            this.prisma.product.findMany({ where, select: { id: true, name: true, unit: true } }),
            this.prisma.user.findMany(named),
            this.prisma.rider.findMany(named),
            this.prisma.zone.findMany(named),
            this.prisma.messageTemplate.findMany(named),
        ]);
        return new Map([
            ...tickets.map((row) => [row.id, `#T-${pad(row.number)}`]),
            ...invoices.map((row) => [row.id, `${row.kind === 'CREDIT_NOTE' ? 'CN' : 'INV'}-${pad(row.number)}`]),
            ...payments.map((row) => [row.id, `PM-${pad(row.number)}`]),
            ...products.map((row) => [row.id, `${row.name} ${row.unit}`]),
            ...[...customers, ...users, ...riders, ...zones, ...templates].map((row) => [row.id, row.name]),
        ]);
    }
};
AuditService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], AuditService);
export { AuditService };
function pad(value) {
    return String(value).padStart(4, '0');
}
//# sourceMappingURL=audit.service.js.map