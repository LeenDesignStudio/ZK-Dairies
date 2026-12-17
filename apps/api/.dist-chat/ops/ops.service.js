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
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional, } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { asDay } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { refundReview } from '../privacy/rules.js';
import { WalletService } from '../wallet/wallet.service.js';
import { MAPS } from '../providers/tokens.js';
import { canDecide } from './rules.js';
const reasonSchema = z.string().trim().min(1).max(200);
const adjustmentSchema = z.object({
    amount: z.number().int().min(-100_000_000).max(100_000_000),
    reason: reasonSchema,
});
const refundSchema = z.object({
    amount: z.number().int().positive().max(100_000_000),
    reason: reasonSchema,
    dispute: z.boolean().optional(),
});
const decisionSchema = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(300).optional() });
let OpsService = class OpsService {
    prisma;
    wallets;
    maps;
    constructor(prisma, wallets, maps) {
        this.prisma = prisma;
        this.wallets = wallets;
        this.maps = maps;
    }
    async searchWallets(query) {
        const q = query.trim();
        const wallets = await this.prisma.wallet.findMany({
            where: q.length === 0 ? {} : { customer: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { phone: q }] } },
            include: { customer: true },
            orderBy: { updatedAt: 'desc' },
            take: 30,
        });
        return wallets.map((wallet) => ({
            id: wallet.id,
            customerId: wallet.customerId,
            name: wallet.customer.name,
            phone: wallet.customer.phone,
            balance: wallet.balance,
            status: wallet.status,
        }));
    }
    async wallet(id) {
        const wallet = await this.prisma.wallet.findUnique({
            where: { id },
            include: {
                customer: true,
                entries: { orderBy: { createdAt: 'desc' }, take: 40 },
                refunds: { orderBy: { createdAt: 'desc' }, take: 20 },
                approvals: { orderBy: { createdAt: 'desc' }, take: 20 },
            },
        });
        if (!wallet) {
            throw new NotFoundException('Not found');
        }
        return {
            id: wallet.id,
            customerId: wallet.customerId,
            name: wallet.customer.name,
            phone: wallet.customer.phone,
            balance: wallet.balance,
            status: wallet.status,
            entries: wallet.entries.map((entry) => ({
                id: entry.id,
                amount: entry.amount,
                type: entry.type,
                createdBy: entry.createdBy,
                approvalId: entry.approvalId,
                at: entry.createdAt.toISOString(),
            })),
            refunds: wallet.refunds.map((refund) => ({
                id: refund.id,
                amount: refund.amount,
                status: refund.status,
                reason: refund.reason,
                dispute: refund.dispute,
            })),
            approvals: wallet.approvals.map((approval) => ({
                id: approval.id,
                kind: approval.kind,
                status: approval.status,
                amount: approval.amount,
                reason: approval.reason,
                requestedBy: approval.requestedBy,
                decidedBy: approval.decidedBy,
            })),
        };
    }
    async requestAdjustment(walletId, body, userId) {
        const input = parseBody(adjustmentSchema, body);
        if (input.amount === 0) {
            throw new BadRequestException('Amount cannot be zero');
        }
        await this.requireWallet(walletId);
        const row = await this.prisma.approval.create({
            data: { kind: 'ADJUSTMENT', walletId, amount: input.amount, reason: input.reason, requestedBy: userId },
        });
        return { id: row.id, status: row.status };
    }
    async requestRefund(walletId, body, userId) {
        const input = parseBody(refundSchema, body);
        await this.requireWallet(walletId);
        const dispute = input.dispute === true;
        const row = await this.prisma.approval.create({
            data: {
                kind: dispute ? 'DISPUTE' : 'REFUND',
                walletId,
                amount: input.amount,
                reason: input.reason,
                requestedBy: userId,
                refunds: { create: { walletId, amount: input.amount, reason: input.reason, dispute } },
            },
        });
        await this.noteRefundPromo(walletId, row.id);
        return { id: row.id, status: row.status };
    }
    /** The note goes back in the answer, which is what the audit log keeps. */
    async decide(id, body, userId) {
        const input = parseBody(decisionSchema, body);
        const note = input.note ? { note: input.note } : {};
        const row = await this.prisma.approval.findUnique({ where: { id }, include: { wallet: true, refunds: true } });
        if (!row || !row.wallet || row.amount === null) {
            throw new NotFoundException('Not found');
        }
        const gate = canDecide(row.requestedBy, userId, row.status);
        if (gate === 'self') {
            throw new BadRequestException('Someone else has to approve this');
        }
        if (gate === 'closed') {
            throw new ConflictException('This request is already decided');
        }
        if (input.decision === 'reject') {
            await this.prisma.approval.update({
                where: { id },
                data: { status: 'REJECTED', decidedBy: userId, decidedAt: new Date() },
            });
            if (row.refunds[0]) {
                await this.prisma.refund.update({ where: { id: row.refunds[0].id }, data: { status: 'REJECTED' } });
            }
            return { id, status: 'REJECTED', ...note };
        }
        const key = `approval:${id}`;
        if (row.kind === 'ADJUSTMENT') {
            await this.wallets.adjust({
                customerId: row.wallet.customerId,
                amount: row.amount,
                approvalId: id,
                idempotencyKey: key,
                createdBy: userId,
            });
        }
        else {
            await this.wallets.refundToWallet({
                customerId: row.wallet.customerId,
                amount: row.amount,
                approvalId: id,
                idempotencyKey: key,
                createdBy: userId,
            });
            if (row.refunds[0]) {
                await this.prisma.refund.update({ where: { id: row.refunds[0].id }, data: { status: 'APPROVED' } });
            }
        }
        await this.prisma.approval.update({
            where: { id },
            data: { status: 'APPROVED', decidedBy: userId, decidedAt: new Date() },
        });
        return { id, status: 'APPROVED', ...note };
    }
    mapInfo() {
        return { attribution: this.maps?.attribution() ?? 'OpenStreetMap' };
    }
    async mapTile(z, x, y) {
        if (!this.maps || !tileIndex(z, x, y)) {
            throw new NotFoundException('Not found');
        }
        try {
            return await this.maps.tile(z, x, y);
        }
        catch (error) {
            if (error instanceof Error && error.message === 'not configured') {
                throw new NotFoundException('Not found');
            }
            throw error;
        }
    }
    async rider(id) {
        const today = asDay(businessDateIso(new Date()));
        const rider = await this.prisma.rider.findUnique({
            where: { id },
            include: {
                devices: { orderBy: { createdAt: 'desc' } },
                shifts: { orderBy: { startedAt: 'desc' }, take: 7 },
                routes: { where: { date: today }, include: { stops: true } },
                reconciliationDays: { where: { date: today }, take: 1 },
                reports: { orderBy: { createdAt: 'desc' }, take: 20 },
            },
        });
        if (!rider) {
            throw new NotFoundException('Not found');
        }
        const day = rider.reconciliationDays[0];
        return {
            id: rider.id,
            name: rider.name,
            phone: rider.phone,
            active: rider.active,
            payoutRatePaisa: rider.payoutRatePaisa,
            devices: rider.devices.map((device) => ({ id: device.id, deviceId: device.deviceId, approved: device.approved })),
            shifts: rider.shifts.map((shift) => ({
                id: shift.id,
                startedAt: shift.startedAt.toISOString(),
                endedAt: shift.endedAt ? shift.endedAt.toISOString() : null,
            })),
            routes: rider.routes.map((route) => ({ id: route.id, slot: route.slot, stops: route.stops.length })),
            payout: day
                ? { expected: day.expectedAmount, collected: day.collectedAmount, handed: day.handedAmount, variance: day.variance, closed: day.closedAt !== null }
                : null,
            reports: rider.reports.map((report) => ({ id: report.id, kind: report.kind, body: report.body, at: report.createdAt.toISOString() })),
        };
    }
    async reports() {
        const rows = await this.prisma.riderReport.findMany({
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: { rider: true },
        });
        return rows.map((report) => ({
            id: report.id,
            rider: report.rider.name,
            kind: report.kind,
            body: report.body,
            at: report.createdAt.toISOString(),
        }));
    }
    async noteRefundPromo(walletId, approvalId) {
        try {
            const wallet = await this.prisma.wallet.findUnique({ where: { id: walletId }, select: { customerId: true } });
            if (!wallet) {
                return;
            }
            const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const promo = await this.prisma.promoRedemption.findFirst({
                where: { customerId: wallet.customerId, createdAt: { gte: since } },
            });
            const reason = refundReview(promo !== null);
            if (!reason) {
                return;
            }
            await this.prisma.rewardReview.create({
                data: {
                    customerId: wallet.customerId,
                    kind: 'REFUND',
                    amount: 0,
                    reason,
                    refType: 'Approval',
                    refId: approvalId,
                    idempotencyKey: `refund-promo:${approvalId}`,
                },
            });
        }
        catch (error) {
            console.error(`Refund review: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async requireWallet(id) {
        const wallet = await this.prisma.wallet.findUnique({ where: { id } });
        if (!wallet) {
            throw new NotFoundException('Not found');
        }
    }
};
OpsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(WalletService)),
    __param(2, Optional()),
    __param(2, Inject(MAPS)),
    __metadata("design:paramtypes", [PrismaClient,
        WalletService, Object])
], OpsService);
export { OpsService };
function tileIndex(z, x, y) {
    if (!Number.isInteger(z) || z < 0 || z > 19) {
        return false;
    }
    const size = 2 ** z;
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
}
//# sourceMappingURL=ops.service.js.map