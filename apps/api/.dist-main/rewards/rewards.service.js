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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { parseBody } from '../parse.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { promoBlocked } from '../privacy/rules.js';
import { WalletService } from '../wallet/wallet.service.js';
const DAY_MS = 24 * 60 * 60 * 1000;
const REFUND_WINDOW_MS = 7 * DAY_MS;
const CASHBACK_KEY = 'rewards.cashbackPercent';
const REFERRAL_KEY = 'rewards.referralPaisa';
const VELOCITY_KEY = 'rewards.velocityPerDay';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REWARD_TYPES = ['PROMO', 'REFERRAL', 'CASHBACK', 'LOYALTY'];
const promoSchema = z.object({
    code: z.string().trim().min(3).max(20).regex(/^[A-Za-z0-9]+$/),
    kind: z.enum(['PERCENT', 'FIXED']),
    amount: z.number().int().positive(),
    minTopUp: z.number().int().min(0).max(100_000_000).optional(),
    perUserLimit: z.number().int().positive().max(1000).optional(),
    totalLimit: z.number().int().positive().max(1_000_000).nullable().optional(),
    firstTopUpOnly: z.boolean().optional(),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    maxCredit: z.number().int().positive().max(100_000_000).nullable().optional(),
    zoneIds: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
});
const activeSchema = z.object({ active: z.boolean() });
const ruleSchema = z.object({
    name: z.string().trim().min(1).max(80),
    everyN: z.number().int().positive().max(365),
    creditAmount: z.number().int().positive().max(100_000_000),
});
const settingsSchema = z.object({
    cashbackPercent: z.number().int().min(0).max(100).optional(),
    referralPaisa: z.number().int().min(0).max(100_000_000).optional(),
    velocityPerDay: z.number().int().min(1).max(100).optional(),
});
const claimSchema = z.object({ code: z.string().trim().min(4).max(20) });
const decisionSchema = z.object({ decision: z.enum(['approve', 'reject']) });
let RewardsService = class RewardsService {
    prisma;
    wallets;
    customers;
    constructor(prisma, wallets, customers) {
        this.prisma = prisma;
        this.wallets = wallets;
        this.customers = customers;
    }
    async checkCode(customerId, code, amount) {
        const promo = await this.promoByCode(code);
        const wallet = await this.walletOf(customerId);
        const problem = await this.problem(promo, customerId, wallet.id, amount, true);
        if (problem) {
            throw new BadRequestException(problem);
        }
        if (promoCredit(promo, amount) < 1) {
            throw new BadRequestException('Promo code is not valid');
        }
        return promo.code;
    }
    async onTopUp(topUpId) {
        const topup = await this.prisma.topUp.findUnique({ where: { id: topUpId }, include: { wallet: true } });
        if (!topup || topup.status !== 'CONFIRMED') {
            return;
        }
        await this.applyCashback(topup.wallet.customerId, topup.id, topup.amount);
        if (topup.promoCode) {
            await this.applyPromo(topup.wallet.customerId, topup.walletId, topup.id, topup.promoCode, topup.amount);
        }
    }
    async onDelivery(deliveryId, customerId) {
        const paid = await this.paidDeliveries(customerId);
        if (paid < 1 || deliveryId.length === 0) {
            return;
        }
        await this.loyalty(customerId, paid);
        await this.referralReward(customerId);
    }
    async issue(header) {
        const customerId = await this.customers.customerId(header);
        const open = await this.prisma.referral.findFirst({ where: { referrerId: customerId, refereeId: null } });
        if (open) {
            return { code: open.code };
        }
        for (let attempt = 0; attempt < 5; attempt += 1) {
            try {
                const created = await this.prisma.referral.create({
                    data: { code: referralCode(), referrerId: customerId },
                });
                return { code: created.code };
            }
            catch (error) {
                if (!isUnique(error)) {
                    throw error;
                }
            }
        }
        throw new BadRequestException('A referral code could not be created');
    }
    async claim(header, body) {
        const customerId = await this.customers.customerId(header);
        const code = parseBody(claimSchema, body).code.toUpperCase();
        const row = await this.prisma.referral.findUnique({ where: { code } });
        if (!row) {
            throw new BadRequestException('Referral code is not valid');
        }
        if (row.referrerId === customerId) {
            throw new BadRequestException('You cannot use your own referral code');
        }
        if (row.refereeId === customerId) {
            return { status: 'LINKED' };
        }
        const mine = await this.prisma.referral.findFirst({ where: { refereeId: customerId } });
        if (mine) {
            throw new BadRequestException('A referral code is already on this account');
        }
        if (row.refereeId) {
            throw new BadRequestException('That referral code has already been used');
        }
        const claimed = await this.prisma.referral.updateMany({
            where: { id: row.id, refereeId: null },
            data: { refereeId: customerId },
        });
        if (claimed.count === 0) {
            throw new BadRequestException('That referral code has already been used');
        }
        return { status: 'LINKED' };
    }
    async createPromo(body) {
        const input = parseBody(promoSchema, body);
        const amount = checkedAmount(input.kind, input.amount);
        const startsAt = optionalDate(input.startsAt, 'Start');
        const endsAt = optionalDate(input.endsAt, 'End');
        if (startsAt && endsAt && endsAt < startsAt) {
            throw new BadRequestException('The promo end is before the start');
        }
        try {
            return await this.prisma.promoCode.create({
                data: {
                    code: input.code.toUpperCase(),
                    kind: input.kind,
                    amount,
                    minTopUp: input.minTopUp ?? 0,
                    perUserLimit: input.perUserLimit ?? 1,
                    totalLimit: input.totalLimit ?? null,
                    firstTopUpOnly: input.firstTopUpOnly ?? false,
                    startsAt,
                    endsAt,
                    maxCredit: input.maxCredit ?? null,
                    zoneIds: await this.knownZones(input.zoneIds ?? []),
                },
            });
        }
        catch (error) {
            if (isUnique(error)) {
                throw new BadRequestException('That promo code already exists');
            }
            throw error;
        }
    }
    promoZones() {
        return this.prisma.zone.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
    }
    async listPromos(now = new Date()) {
        const [rows, zones] = await Promise.all([
            this.prisma.promoCode.findMany({ orderBy: [{ active: 'desc' }, { code: 'asc' }], include: { _count: { select: { redemptions: true } } } }),
            this.prisma.zone.findMany({ select: { id: true, name: true } }),
        ]);
        const names = new Map(zones.map((zone) => [zone.id, zone.name]));
        return rows.map(({ _count, ...row }) => ({
            ...row,
            used: _count.redemptions,
            zones: row.zoneIds.flatMap((id) => names.get(id) ?? []),
            ended: row.endsAt !== null && row.endsAt < now,
        }));
    }
    async summary(now = new Date()) {
        const month = new Date(`${businessDateIso(now).slice(0, 7)}-01T00:00:00+05:00`);
        const week = new Date(now.getTime() - 7 * DAY_MS);
        const rewards = { kind: { in: [...REWARD_TYPES] } };
        const [activeCodes, redeemedThisMonth, referralSignUps, flagged, held, releasedThisWeek, rejectedThisWeek] = await Promise.all([
            this.prisma.promoCode.count({ where: { active: true, OR: [{ endsAt: null }, { endsAt: { gte: now } }] } }),
            this.prisma.promoRedemption.count({ where: { createdAt: { gte: month } } }),
            this.prisma.referral.count({ where: { refereeId: { not: null } } }),
            this.prisma.rewardReview.count({ where: { status: 'PENDING' } }),
            this.prisma.rewardReview.aggregate({ where: { status: 'PENDING', ...rewards }, _count: true, _sum: { amount: true } }),
            this.prisma.rewardReview.count({ where: { status: 'APPROVED', decidedAt: { gte: week }, ...rewards } }),
            this.prisma.rewardReview.count({ where: { status: 'REJECTED', decidedAt: { gte: week }, ...rewards } }),
        ]);
        return {
            activeCodes,
            redeemedThisMonth,
            referralSignUps,
            flagged,
            held: { count: held._count, amount: held._sum.amount ?? 0, releasedThisWeek, rejectedThisWeek },
        };
    }
    async referrals() {
        const rows = await this.prisma.referral.findMany({
            where: { refereeId: { not: null } },
            include: { referrer: { select: { name: true } }, referee: { select: { name: true, createdAt: true } } },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });
        return rows.map((row) => ({
            id: row.id,
            code: row.code,
            referrer: row.referrer.name,
            friend: row.referee?.name ?? null,
            joinedAt: row.referee?.createdAt ?? null,
            rewardedAt: row.rewardedAt,
        }));
    }
    async setPromoActive(id, body) {
        const active = parseBody(activeSchema, body).active;
        const promo = await this.prisma.promoCode.findUnique({ where: { id } });
        if (!promo) {
            throw new NotFoundException('Promo not found');
        }
        await this.prisma.promoCode.update({ where: { id }, data: { active } });
        return { id, active };
    }
    async createRule(body) {
        const input = parseBody(ruleSchema, body);
        const rule = await this.prisma.loyaltyRule.create({ data: input });
        return { id: rule.id, name: rule.name, everyN: rule.everyN, creditAmount: rule.creditAmount, active: rule.active };
    }
    listRules() {
        return this.prisma.loyaltyRule.findMany({ orderBy: { name: 'asc' } });
    }
    async setRuleActive(id, body) {
        const active = parseBody(activeSchema, body).active;
        const rule = await this.prisma.loyaltyRule.findUnique({ where: { id } });
        if (!rule) {
            throw new NotFoundException('Loyalty rule not found');
        }
        await this.prisma.loyaltyRule.update({ where: { id }, data: { active } });
        return { id, active };
    }
    async settings() {
        return {
            cashbackPercent: await this.numberSetting(CASHBACK_KEY, 0, 100),
            referralPaisa: await this.numberSetting(REFERRAL_KEY, 0, 100_000_000),
            velocityPerDay: await this.numberSetting(VELOCITY_KEY, 3, 100, 1),
        };
    }
    async updateSettings(body) {
        const input = parseBody(settingsSchema, body);
        if (input.cashbackPercent !== undefined) {
            await this.writeSetting(CASHBACK_KEY, input.cashbackPercent);
        }
        if (input.referralPaisa !== undefined) {
            await this.writeSetting(REFERRAL_KEY, input.referralPaisa);
        }
        if (input.velocityPerDay !== undefined) {
            await this.writeSetting(VELOCITY_KEY, input.velocityPerDay);
        }
        return this.settings();
    }
    async listReviews() {
        const rows = await this.prisma.rewardReview.findMany({
            where: { status: 'PENDING', kind: { in: [...REWARD_TYPES] } },
            orderBy: { createdAt: 'asc' },
            take: 100,
            include: { customer: { select: { name: true } } },
        });
        return rows.map((row) => ({
            id: row.id,
            customerId: row.customerId,
            customer: row.customer.name,
            kind: row.kind,
            amount: row.amount,
            reason: row.reason,
            status: row.status,
            createdAt: row.createdAt,
        }));
    }
    async decide(id, body, actorId) {
        const decision = parseBody(decisionSchema, body).decision;
        const review = await this.prisma.rewardReview.findUnique({ where: { id } });
        if (!review) {
            throw new NotFoundException('Reward review not found');
        }
        if (review.status !== 'PENDING') {
            return { status: review.status };
        }
        if (decision === 'reject') {
            await this.prisma.rewardReview.update({
                where: { id },
                data: { status: 'REJECTED', decidedBy: actorId, decidedAt: new Date() },
            });
            return { status: 'REJECTED' };
        }
        // A flagged refund or top-up carries no money. Approving it only records that staff looked at it.
        if (review.amount > 0) {
            await this.wallets.grant({
                customerId: review.customerId,
                amount: review.amount,
                type: rewardKind(review.kind),
                idempotencyKey: review.idempotencyKey,
                refType: review.refType,
                refId: review.refId,
                createdBy: actorId,
            });
        }
        await this.prisma.rewardReview.update({
            where: { id },
            data: { status: 'APPROVED', decidedBy: actorId, decidedAt: new Date() },
        });
        return { status: 'APPROVED' };
    }
    async applyCashback(customerId, topUpId, amount) {
        const percent = await this.numberSetting(CASHBACK_KEY, 0, 100);
        const credit = Math.floor((amount * percent) / 100);
        if (credit < 1) {
            return;
        }
        await this.postReward({
            customerId,
            kind: 'CASHBACK',
            amount: credit,
            refType: 'TopUp',
            refId: topUpId,
            idempotencyKey: `cashback:${topUpId}`,
        });
    }
    async applyPromo(customerId, walletId, topUpId, code, amount) {
        const promo = await this.prisma.promoCode.findUnique({ where: { code } });
        if (!promo) {
            return;
        }
        const existing = await this.prisma.promoRedemption.findFirst({ where: { topUpId } });
        if (promoBlocked(await this.promoOnSharedDevice(promo.id, customerId))) {
            return;
        }
        const credit = promoCredit(promo, amount);
        if (!existing) {
            const problem = await this.problem(promo, customerId, walletId, amount, false);
            if (problem || credit < 1) {
                return;
            }
            try {
                await this.prisma.promoRedemption.create({ data: { promoId: promo.id, customerId, topUpId } });
            }
            catch (error) {
                if (!isUnique(error)) {
                    throw error;
                }
            }
        }
        if (credit < 1) {
            return;
        }
        await this.postReward({
            customerId,
            kind: 'PROMO',
            amount: credit,
            refType: 'PromoCode',
            refId: promo.id,
            idempotencyKey: `promo:${topUpId}`,
        });
    }
    async loyalty(customerId, paid) {
        const rules = await this.prisma.loyaltyRule.findMany({ where: { active: true } });
        for (const rule of rules) {
            if (rule.everyN < 1 || rule.creditAmount < 1) {
                continue;
            }
            const milestones = Math.floor(paid / rule.everyN);
            for (let step = 1; step <= milestones; step += 1) {
                await this.postReward({
                    customerId,
                    kind: 'LOYALTY',
                    amount: rule.creditAmount,
                    refType: 'LoyaltyRule',
                    refId: rule.id,
                    idempotencyKey: `loyalty:${rule.id}:${customerId}:${step}`,
                });
            }
        }
    }
    async referralReward(customerId) {
        const referral = await this.prisma.referral.findFirst({ where: { refereeId: customerId, rewardedAt: null } });
        if (!referral) {
            return;
        }
        const amount = await this.numberSetting(REFERRAL_KEY, 0, 100_000_000);
        if (amount < 1) {
            return;
        }
        await this.postReward({
            customerId: referral.referrerId,
            kind: 'REFERRAL',
            amount,
            refType: 'Referral',
            refId: referral.id,
            idempotencyKey: `referral:${referral.id}:referrer`,
        });
        await this.postReward({
            customerId,
            kind: 'REFERRAL',
            amount,
            refType: 'Referral',
            refId: referral.id,
            idempotencyKey: `referral:${referral.id}:referee`,
        });
        await this.prisma.referral.updateMany({
            where: { id: referral.id, rewardedAt: null },
            data: { rewardedAt: new Date() },
        });
    }
    async postReward(input) {
        const posted = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (posted) {
            return;
        }
        const waiting = await this.prisma.rewardReview.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (waiting) {
            return;
        }
        const reason = await this.fraudReason(input.customerId, input.kind, input.refType, input.refId);
        if (reason) {
            try {
                await this.prisma.rewardReview.create({
                    data: {
                        customerId: input.customerId,
                        kind: input.kind,
                        amount: input.amount,
                        reason,
                        refType: input.refType,
                        refId: input.refId,
                        idempotencyKey: input.idempotencyKey,
                    },
                });
            }
            catch (error) {
                if (!isUnique(error)) {
                    throw error;
                }
            }
            return;
        }
        await this.wallets.grant({
            customerId: input.customerId,
            amount: input.amount,
            type: input.kind,
            idempotencyKey: input.idempotencyKey,
            refType: input.refType,
            refId: input.refId,
        });
    }
    async fraudReason(customerId, kind, refType, refId) {
        if (await this.sharedDevice(customerId)) {
            return 'This device is already used by another customer';
        }
        const phone = await this.phoneReuse(customerId, kind, refType, refId);
        if (phone) {
            return phone;
        }
        if (kind !== 'LOYALTY' && (await this.refundAfterPromo(customerId))) {
            return 'A refund followed a promo';
        }
        if (await this.tooFast(customerId)) {
            return 'Too many rewards in one day';
        }
        return null;
    }
    async sharedDevice(customerId) {
        const mine = await this.prisma.deviceToken.findMany({ where: { customerId } });
        const ids = mine.flatMap((row) => (row.deviceId ? [row.deviceId] : []));
        if (ids.length === 0) {
            return false;
        }
        const others = await this.prisma.deviceToken.findMany({ where: { deviceId: { in: ids } } });
        return others.some((row) => row.customerId !== null && row.customerId !== customerId);
    }
    async phoneReuse(customerId, kind, refType, refId) {
        const message = 'This phone is already used by another customer';
        if (refType === 'Referral') {
            const referral = await this.prisma.referral.findUnique({
                where: { id: refId },
                include: { referrer: true, referee: true },
            });
            if (referral?.referee && digits(referral.referrer.phone) === digits(referral.referee.phone)) {
                return message;
            }
        }
        if (kind !== 'PROMO' || refType !== 'PromoCode') {
            return null;
        }
        const me = await this.prisma.customer.findUnique({ where: { id: customerId } });
        if (!me) {
            return null;
        }
        const redemptions = await this.prisma.promoRedemption.findMany({
            where: { promoId: refId },
            include: { customer: true },
        });
        const reused = redemptions.some((row) => row.customerId !== customerId && digits(row.customer.phone) === digits(me.phone));
        return reused ? message : null;
    }
    async refundAfterPromo(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        const redemption = await this.prisma.promoRedemption.findFirst({
            where: { customerId },
            orderBy: { createdAt: 'asc' },
        });
        if (!wallet || !redemption) {
            return false;
        }
        const refund = await this.prisma.refund.findFirst({
            where: { walletId: wallet.id, createdAt: { gt: redemption.createdAt } },
        });
        if (!refund) {
            return false;
        }
        return Date.now() - refund.createdAt.getTime() <= REFUND_WINDOW_MS;
    }
    async tooFast(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        const since = new Date(Date.now() - DAY_MS);
        const posted = wallet
            ? await this.prisma.ledgerEntry.count({
                where: {
                    walletId: wallet.id,
                    type: { in: [...REWARD_TYPES] },
                    createdAt: { gt: since },
                },
            })
            : 0;
        const waiting = await this.prisma.rewardReview.count({
            where: { customerId, status: 'PENDING', createdAt: { gt: since } },
        });
        const limit = await this.numberSetting(VELOCITY_KEY, 3, 100, 1);
        return posted + waiting >= limit;
    }
    async problem(promo, customerId, walletId, amount, atStart) {
        const now = new Date();
        if (!promo.active) {
            return 'Promo code is not valid';
        }
        if (promo.startsAt && now < promo.startsAt) {
            return 'This promo has not started';
        }
        if (promo.endsAt && now > promo.endsAt) {
            return 'This promo has ended';
        }
        if (amount < promo.minTopUp) {
            return 'This top-up is below the minimum for that promo';
        }
        if (promo.zoneIds && promo.zoneIds.length > 0) {
            const inside = await this.prisma.address.count({ where: { customerId, zoneId: { in: promo.zoneIds } } });
            if (inside === 0) {
                return 'This promo is not for your area';
            }
        }
        const confirmed = await this.prisma.topUp.count({ where: { walletId, status: 'CONFIRMED' } });
        if (promo.firstTopUpOnly && (atStart ? confirmed !== 0 : confirmed > 1)) {
            return 'This promo is for a first top-up only';
        }
        const mine = await this.prisma.promoRedemption.count({ where: { promoId: promo.id, customerId } });
        if (mine >= promo.perUserLimit) {
            return 'This promo has already been used';
        }
        if (promo.totalLimit !== null) {
            const total = await this.prisma.promoRedemption.count({ where: { promoId: promo.id } });
            if (total >= promo.totalLimit) {
                return 'This promo has already been used';
            }
        }
        return null;
    }
    async promoOnSharedDevice(promoId, customerId) {
        const mine = await this.prisma.deviceToken.findMany({
            where: { customerId },
            select: { deviceId: true },
        });
        const ids = mine.flatMap((row) => (row.deviceId ? [row.deviceId] : []));
        if (ids.length === 0) {
            return false;
        }
        const holders = await this.prisma.deviceToken.findMany({
            where: { deviceId: { in: ids } },
            select: { customerId: true },
        });
        const otherIds = [...new Set(holders.flatMap((row) => (row.customerId && row.customerId !== customerId ? [row.customerId] : [])))];
        if (otherIds.length === 0) {
            return false;
        }
        const redeemed = await this.prisma.promoRedemption.findFirst({
            where: { promoId, customerId: { in: otherIds } },
        });
        return redeemed !== null;
    }
    async knownZones(ids) {
        const unique = [...new Set(ids)];
        if (unique.length === 0) {
            return [];
        }
        const found = await this.prisma.zone.count({ where: { id: { in: unique } } });
        if (found !== unique.length) {
            throw new BadRequestException('Choose a zone from the list');
        }
        return unique;
    }
    async promoByCode(code) {
        const promo = await this.prisma.promoCode.findUnique({ where: { code: code.trim().toUpperCase() } });
        if (!promo) {
            throw new BadRequestException('Promo code is not valid');
        }
        return promo;
    }
    async walletOf(customerId) {
        const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
        if (!wallet) {
            throw new NotFoundException('Wallet not found');
        }
        return wallet;
    }
    async paidDeliveries(customerId) {
        return this.prisma.delivery.count({
            where: { status: 'DELIVERED', qty: { gt: 0 }, subscription: { customerId } },
        });
    }
    async numberSetting(key, fallback, max, min = 0) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        if (typeof row?.value !== 'number' || !Number.isSafeInteger(row.value) || row.value < min || row.value > max) {
            return fallback;
        }
        return row.value;
    }
    async writeSetting(key, value) {
        await this.prisma.setting.upsert({
            where: { key },
            create: { key, value },
            update: { value },
        });
    }
};
RewardsService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(WalletService)),
    __param(2, Inject(CustomerAuthService)),
    __metadata("design:paramtypes", [PrismaClient,
        WalletService,
        CustomerAuthService])
], RewardsService);
export { RewardsService };
/** The credit for one top-up. A maximum credit caps it. */
export function promoCredit(promo, topUp) {
    const percentOk = promo.amount >= 1 && promo.amount <= 100;
    const credit = promo.kind === 'FIXED' ? promo.amount : percentOk ? Math.floor((topUp * promo.amount) / 100) : 0;
    return promo.maxCredit ? Math.min(credit, promo.maxCredit) : credit;
}
function checkedAmount(kind, amount) {
    if (kind === 'PERCENT' && amount > 100) {
        throw new BadRequestException('Percent must be between 1 and 100');
    }
    if (kind === 'FIXED' && amount > 100_000_000) {
        throw new BadRequestException('Amount must be a positive number of paisa');
    }
    return amount;
}
function optionalDate(value, label) {
    if (value === undefined) {
        return null;
    }
    const time = Date.parse(value);
    if (Number.isNaN(time)) {
        throw new BadRequestException(`${label} is not a valid date`);
    }
    return new Date(time);
}
function referralCode() {
    let code = '';
    for (let index = 0; index < 8; index += 1) {
        code += CODE_ALPHABET.charAt(randomInt(CODE_ALPHABET.length));
    }
    return code;
}
function digits(phone) {
    return phone.replace(/\D/g, '');
}
function rewardKind(value) {
    if (value === 'PROMO' || value === 'REFERRAL' || value === 'CASHBACK' || value === 'LOYALTY') {
        return value;
    }
    throw new BadRequestException('Reward review not found');
}
function isUnique(error) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
//# sourceMappingURL=rewards.service.js.map