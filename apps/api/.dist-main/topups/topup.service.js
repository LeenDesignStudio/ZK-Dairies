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
import { PrismaClient } from '@zk/db';
import { z } from 'zod';
import { parseBody } from '../parse.js';
import { PAYMENTS, STORAGE } from '../providers/tokens.js';
import { PaymentGatewaySet } from '../providers/payment-gateway.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { NotifyService } from '../notify/notify.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { topUpReview } from '../privacy/rules.js';
import { WalletService } from '../wallet/wallet.service.js';
const REVIEW_AFTER_MS = 30 * 60 * 1000;
const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000;
const PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const gatewaySchema = z.enum(['jazzcash', 'easypaisa', 'card']);
const startSchema = z.object({
    gateway: gatewaySchema,
    amount: z.number().int().positive().max(100_000_000),
    code: z.string().trim().min(3).max(20).optional(),
});
const bankSchema = z.object({
    amount: z.number().int().positive().max(100_000_000),
    proofBase64: z.string().trim().min(1).max(3_000_000),
    contentType: z.string().trim().min(1).max(100),
    code: z.string().trim().min(3).max(20).optional(),
    reference: z.string().trim().max(60).optional(),
});
const callbackSchema = z.record(z.string(), z.string());
const reviewSchema = z.object({
    decision: z.enum(['confirm', 'reject']),
});
let TopUpService = class TopUpService {
    prisma;
    wallets;
    payments;
    storage;
    customers;
    rewards;
    notify;
    constructor(prisma, wallets, payments, storage, customers, rewards, notify) {
        this.prisma = prisma;
        this.wallets = wallets;
        this.payments = payments;
        this.storage = storage;
        this.customers = customers;
        this.rewards = rewards;
        this.notify = notify;
    }
    async start(header, body) {
        const input = parseBody(startSchema, body);
        const customerId = await this.customers.customerId(header);
        const promoCode = await this.promoFor(customerId, input.code, input.amount);
        const wallet = await this.walletOf(customerId);
        const row = await this.prisma.topUp.create({
            data: {
                walletId: wallet.id,
                gateway: input.gateway,
                amount: input.amount,
                status: 'PENDING',
                ...(promoCode ? { promoCode } : {}),
            },
        });
        const session = await this.payments.gateway(input.gateway).checkout({ topUpId: row.id, amount: input.amount });
        return { id: row.id, url: session.url, status: 'PENDING' };
    }
    async startBank(header, body) {
        const input = parseBody(bankSchema, body);
        if (!PROOF_TYPES.has(input.contentType)) {
            throw new BadRequestException('Proof must be a JPEG, PNG, WebP, or PDF');
        }
        const bytes = Buffer.from(input.proofBase64, 'base64');
        if (bytes.length === 0 || bytes.length > 2_000_000) {
            throw new BadRequestException('Proof image is empty or too large');
        }
        const customerId = await this.customers.customerId(header);
        const promoCode = await this.promoFor(customerId, input.code, input.amount);
        const wallet = await this.walletOf(customerId);
        const row = await this.prisma.topUp.create({
            data: {
                walletId: wallet.id,
                gateway: 'bank',
                amount: input.amount,
                status: 'PENDING',
                ...(input.reference ? { reference: input.reference } : {}),
                ...(promoCode ? { promoCode } : {}),
            },
        });
        const proofKey = `topups/${row.id}`;
        await this.storage.put({ key: proofKey, body: new Uint8Array(bytes), contentType: input.contentType });
        await this.prisma.topUp.update({ where: { id: row.id }, data: { proofKey } });
        return { id: row.id, status: 'PENDING' };
    }
    async callback(gateway, body) {
        const name = gatewayName(gateway);
        const payload = parseBody(callbackSchema, body);
        const claim = this.payments.gateway(name).readCallback(payload);
        if (!claim) {
            throw new BadRequestException('Payment signature is not valid');
        }
        const topup = await this.prisma.topUp.findUnique({ where: { id: claim.topUpId } });
        if (!topup || topup.gateway !== name) {
            throw new NotFoundException('Top-up not found');
        }
        await this.prisma.topUp.update({ where: { id: topup.id }, data: { rawCallback: payload } });
        return this.settle(topup.id);
    }
    /** Ask the gateway about one top-up now, instead of waiting for its callback. */
    refresh(id) {
        return this.settle(id);
    }
    async review(id, decision, actorId) {
        const choice = parseBody(reviewSchema, decision).decision;
        const topup = await this.prisma.topUp.findUnique({ where: { id }, include: { wallet: true } });
        if (!topup) {
            throw new NotFoundException('Top-up not found');
        }
        if (topup.gateway !== 'bank') {
            throw new BadRequestException('This top-up is waiting on the gateway');
        }
        if (topup.status === 'CONFIRMED') {
            await this.reward(topup.id);
            return { status: 'CONFIRMED' };
        }
        if (topup.status !== 'PENDING') {
            throw new BadRequestException('This top-up is already closed');
        }
        if (!topup.proofKey) {
            throw new BadRequestException('This top-up has no proof');
        }
        if (choice === 'reject') {
            await this.prisma.topUp.update({ where: { id }, data: { status: 'FAILED' } });
            return { status: 'FAILED' };
        }
        const gatewayRef = `bank:${topup.id}`;
        await this.credit(topup.wallet.customerId, topup.amount, gatewayRef, actorId);
        await this.prisma.topUp.update({ where: { id }, data: { status: 'CONFIRMED', gatewayRef } });
        await this.reward(id);
        return { status: 'CONFIRMED' };
    }
    async reconcile(now = new Date()) {
        const due = await this.prisma.topUp.findMany({
            where: {
                status: 'PENDING',
                gateway: { in: ['jazzcash', 'easypaisa', 'card'] },
                createdAt: { lt: new Date(now.getTime() - REVIEW_AFTER_MS) },
            },
        });
        let confirmed = 0;
        let expired = 0;
        for (const row of due) {
            try {
                const result = await this.settle(row.id);
                if (result.status === 'CONFIRMED') {
                    confirmed += 1;
                    continue;
                }
                if (result.status === 'PENDING' && now.getTime() - row.createdAt.getTime() >= EXPIRE_AFTER_MS) {
                    const closed = await this.prisma.topUp.updateMany({
                        where: { id: row.id, status: 'PENDING' },
                        data: { status: 'EXPIRED' },
                    });
                    expired += closed.count;
                }
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'failed';
                console.error(`Top-up review: ${message}`);
            }
        }
        return { confirmed, expired };
    }
    async settle(id) {
        const topup = await this.prisma.topUp.findUnique({ where: { id }, include: { wallet: true } });
        if (!topup) {
            throw new NotFoundException('Top-up not found');
        }
        if (topup.status === 'CONFIRMED') {
            await this.reward(topup.id);
            return { status: 'CONFIRMED' };
        }
        if (topup.status !== 'PENDING' || !gatewaySchema.safeParse(topup.gateway).success) {
            return { status: topup.status };
        }
        const name = gatewaySchema.parse(topup.gateway);
        let inquiry;
        try {
            inquiry = await this.payments.gateway(name).inquire({ topUpId: topup.id, amount: topup.amount });
        }
        catch {
            throw new BadRequestException('Payment could not be confirmed');
        }
        if (inquiry.failed) {
            await this.prisma.topUp.update({ where: { id }, data: { status: 'FAILED' } });
            return { status: 'FAILED' };
        }
        if (!inquiry.paid || inquiry.amount !== topup.amount || inquiry.gatewayRef.trim().length === 0) {
            return { status: 'PENDING' };
        }
        const owner = await this.prisma.topUp.findUnique({ where: { gatewayRef: inquiry.gatewayRef } });
        if (owner && owner.id !== topup.id) {
            return { status: 'PENDING' };
        }
        await this.credit(topup.wallet.customerId, topup.amount, inquiry.gatewayRef);
        await this.prisma.topUp.update({ where: { id }, data: { status: 'CONFIRMED', gatewayRef: inquiry.gatewayRef } });
        await this.reward(id);
        return { status: 'CONFIRMED' };
    }
    async promoFor(customerId, code, amount) {
        if (!code) {
            return undefined;
        }
        if (!this.rewards) {
            throw new BadRequestException('Promo code is not valid');
        }
        return this.rewards.checkCode(customerId, code, amount);
    }
    async reward(topUpId) {
        try {
            await this.rewards?.onTopUp(topUpId);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'failed';
            console.error(`Top-up reward: ${message}`);
        }
    }
    async credit(customerId, amount, gatewayRef, createdBy) {
        await this.wallets.credit({
            customerId,
            amount,
            idempotencyKey: `topup:${gatewayRef}`,
            createdBy,
        });
        await this.noteVelocity(customerId);
        if (!this.notify) {
            return;
        }
        try {
            await this.notify.sendEvent({ customerId, event: 'WALLET' });
        }
        catch (error) {
            console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async noteVelocity(customerId) {
        try {
            const since = new Date(Date.now() - 60 * 60 * 1000);
            const count = await this.prisma.topUp.count({
                where: { wallet: { customerId }, status: 'CONFIRMED', updatedAt: { gte: since } },
            });
            const reason = topUpReview(count);
            if (!reason) {
                return;
            }
            const hour = new Date().toISOString().slice(0, 13);
            await this.prisma.rewardReview.create({
                data: {
                    customerId,
                    kind: 'TOPUP',
                    amount: 0,
                    reason,
                    refType: 'Customer',
                    refId: customerId,
                    idempotencyKey: `topup-velocity:${customerId}:${hour}`,
                },
            });
        }
        catch (error) {
            console.error(`Top-up review: ${error instanceof Error ? error.message : 'failed'}`);
        }
    }
    async walletOf(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        return wallet;
    }
};
TopUpService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(WalletService)),
    __param(2, Inject(PAYMENTS)),
    __param(3, Inject(STORAGE)),
    __param(4, Inject(CustomerAuthService)),
    __param(5, Optional()),
    __param(5, Inject(RewardsService)),
    __param(6, Optional()),
    __param(6, Inject(NotifyService)),
    __metadata("design:paramtypes", [PrismaClient,
        WalletService,
        PaymentGatewaySet, Object, CustomerAuthService,
        RewardsService,
        NotifyService])
], TopUpService);
export { TopUpService };
function gatewayName(value) {
    const parsed = gatewaySchema.safeParse(value);
    if (!parsed.success) {
        throw new NotFoundException('Gateway not found');
    }
    return parsed.data;
}
//# sourceMappingURL=topup.service.js.map