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
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { parseBody } from '../parse.js';
import { deviceName } from './rules.js';
const HOUR_MS = 60 * 60 * 1000;
const decisionSchema = z.object({ decision: z.enum(['approve', 'reject']) });
const revokeSchema = z.object({ kind: z.enum(['staff', 'customer', 'rider', 'device']) });
const STORED = [
    { table: 'Customer', column: 'phone', model: 'customer' },
    { table: 'Rider', column: 'phone', model: 'rider' },
    { table: 'FamilyContact', column: 'phone', model: 'familyContact' },
    { table: 'Lead', column: 'phone', model: 'lead' },
    { table: 'Lead', column: 'addressText', model: 'lead' },
    { table: 'FlowSubmission', column: 'phone', model: 'flowSubmission' },
    { table: 'OtpChallenge', column: 'phone', model: 'otpChallenge' },
    { table: 'Address', column: 'text', model: 'address' },
    { table: 'Payment', column: 'reference', model: 'payment' },
    { table: 'TopUp', column: 'gatewayRef', model: 'topUp' },
    { table: 'GatewaySettlement', column: 'gatewayRef', model: 'gatewaySettlement' },
];
let PrivacyService = class PrivacyService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async onModuleInit() {
        for (const column of STORED) {
            try {
                await this.sealColumn(column.table, column.column, column.model);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'failed';
                console.error(`Seal ${column.table}.${column.column}: ${message}`);
            }
        }
    }
    async requests() {
        const rows = await this.prisma.dataRequest.findMany({
            include: { customer: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return rows.map((row) => ({
            id: row.id,
            kind: row.kind,
            status: row.status,
            customer: row.customer.name,
            at: row.createdAt.toISOString(),
        }));
    }
    async decide(id, body) {
        const input = parseBody(decisionSchema, body);
        const row = await this.prisma.dataRequest.findUnique({ where: { id }, include: { customer: true } });
        if (!row) {
            throw new NotFoundException('Not found');
        }
        if (row.status !== 'PENDING') {
            throw new ConflictException('This request is already decided');
        }
        if (input.decision === 'reject') {
            await this.prisma.dataRequest.update({ where: { id }, data: { status: 'REJECTED' } });
            return { id, status: 'REJECTED' };
        }
        if (row.kind === 'EXPORT') {
            await this.prisma.dataRequest.update({ where: { id }, data: { status: 'DONE' } });
            return { id, status: 'DONE' };
        }
        await this.removeCustomer(row.customerId, id);
        return { id, status: 'DONE' };
    }
    /** The customer's copy of their data. The read is logged here, because the audit log only follows writes and must not hold the copy. */
    async download(id, actorId) {
        const row = await this.prisma.dataRequest.findUnique({ where: { id } });
        if (!row || row.kind !== 'EXPORT' || row.status !== 'DONE') {
            throw new NotFoundException('Not found');
        }
        const copy = await this.exportOf(row.customerId);
        await this.prisma.auditLog.create({ data: { actorId, action: 'GET requests.export', entity: 'privacy', entityId: id } });
        return copy;
    }
    /** Refunds and top-ups the fraud checks noted. They hold no money; staff look at the account and close them. */
    async flags() {
        const rows = await this.prisma.rewardReview.findMany({
            where: { status: 'PENDING', kind: { in: ['REFUND', 'TOPUP'] } },
            include: { customer: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return Promise.all(rows.map(async (row) => ({
            id: row.id,
            customer: row.customer.name,
            kind: row.kind === 'REFUND' ? 'REFUND' : 'TOPUP',
            reason: row.reason,
            amount: row.kind === 'REFUND' ? await this.refundAmount(row.refId) : await this.hourOfTopUps(row.customerId, row.createdAt),
            at: row.createdAt.toISOString(),
        })));
    }
    async refundAmount(approvalId) {
        const approval = await this.prisma.approval.findUnique({ where: { id: approvalId }, select: { amount: true } });
        return approval?.amount ?? 0;
    }
    async hourOfTopUps(customerId, until) {
        const sum = await this.prisma.ledgerEntry.aggregate({
            where: { type: 'TOPUP', wallet: { customerId }, createdAt: { gt: new Date(until.getTime() - HOUR_MS), lte: until } },
            _sum: { amount: true },
        });
        return sum._sum.amount ?? 0;
    }
    async sessions() {
        const live = { revokedAt: null, expiresAt: { gt: new Date() } };
        const [staff, customers, riders, devices] = await Promise.all([
            this.prisma.refreshToken.findMany({
                where: live,
                include: { user: { select: { name: true, roles: { select: { role: { select: { name: true } } }, take: 1 } } } },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
            this.prisma.customerSession.findMany({
                where: live,
                include: { customer: { select: { name: true } } },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
            this.prisma.riderSession.findMany({
                where: live,
                include: { rider: { select: { name: true } } },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
            this.prisma.riderDevice.findMany({
                where: { approved: true },
                include: { rider: { select: { name: true } } },
                orderBy: { createdAt: 'desc' },
                take: 50,
            }),
        ]);
        return [
            ...staff.map((row) => ({
                id: row.id,
                kind: 'staff',
                who: row.user.name,
                role: row.user.roles[0]?.role.name ?? null,
                device: deviceName(row.userAgent),
                at: row.createdAt.toISOString(),
            })),
            ...customers.map((row) => ({ id: row.id, kind: 'customer', who: row.customer.name, role: null, device: null, at: row.createdAt.toISOString() })),
            ...riders.map((row) => ({ id: row.id, kind: 'rider', who: row.rider.name, role: null, device: null, at: row.createdAt.toISOString() })),
            ...devices.map((row) => ({ id: row.id, kind: 'device', who: row.rider.name, role: null, device: row.model, at: row.createdAt.toISOString() })),
        ];
    }
    async revoke(id, body) {
        const input = parseBody(revokeSchema, body);
        if (input.kind === 'staff') {
            const row = await this.prisma.refreshToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
            return found(id, row.count);
        }
        if (input.kind === 'customer') {
            const row = await this.prisma.customerSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
            return found(id, row.count);
        }
        if (input.kind === 'rider') {
            const row = await this.prisma.riderSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
            return found(id, row.count);
        }
        const row = await this.prisma.riderDevice.updateMany({ where: { id, approved: true }, data: { approved: false, revokedAt: new Date() } });
        return found(id, row.count);
    }
    async exportOf(customerId) {
        const customer = await this.prisma.customer.findUnique({
            where: { id: customerId },
            include: {
                addresses: { select: { label: true, text: true } },
                subscriptions: { select: { status: true, qtyPerDay: true, slot: true } },
                wallet: { select: { balance: true } },
            },
        });
        if (!customer) {
            throw new NotFoundException('Not found');
        }
        return {
            name: customer.name,
            phone: customer.phone,
            language: customer.language,
            status: customer.status,
            addresses: customer.addresses.map((address) => ({ label: address.label, text: address.text })),
            subscriptions: customer.subscriptions.map((subscription) => ({
                status: subscription.status,
                qtyPerDay: subscription.qtyPerDay,
                slot: subscription.slot,
            })),
            balance: customer.wallet?.balance ?? null,
        };
    }
    async removeCustomer(customerId, requestId) {
        await this.prisma.$transaction([
            this.prisma.customer.update({
                where: { id: customerId },
                data: { name: 'Deleted customer', phone: `deleted:${customerId}`, status: 'INACTIVE', contactEmail: null, photoKey: null, whatsappOptIn: false },
            }),
            this.prisma.address.updateMany({ where: { customerId }, data: { text: 'Removed', instructions: null } }),
            this.prisma.familyContact.deleteMany({ where: { customerId } }),
            this.prisma.deviceToken.deleteMany({ where: { customerId } }),
            this.prisma.subscription.updateMany({
                where: { customerId, status: { not: 'CANCELLED' } },
                data: { status: 'CANCELLED' },
            }),
            this.prisma.customerSession.updateMany({
                where: { customerId, revokedAt: null },
                data: { revokedAt: new Date() },
            }),
            this.prisma.dataRequest.update({ where: { id: requestId }, data: { status: 'DONE' } }),
        ]);
    }
    async sealColumn(table, column, model) {
        const rows = await this.prisma.$queryRawUnsafe(`SELECT id, "${column}" AS value FROM "${table}" WHERE "${column}" IS NOT NULL AND "${column}" NOT LIKE 'zk1.%'`);
        for (const row of rows) {
            if (row.value === null) {
                continue;
            }
            const delegates = this.prisma;
            await delegates[model].update({ where: { id: row.id }, data: { [column]: row.value } });
        }
    }
};
PrivacyService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], PrivacyService);
export { PrivacyService };
function found(id, count) {
    if (count < 1) {
        throw new NotFoundException('Not found');
    }
    return { id };
}
//# sourceMappingURL=privacy.service.js.map