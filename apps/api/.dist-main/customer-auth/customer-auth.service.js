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
import { HttpException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { loadEnv } from '../env.js';
import { NOW } from '../auth/now.js';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_MS } from '../auth/policy.js';
import { SMS } from '../providers/tokens.js';
import { reviewerLogin, reviewerMatches } from '../handover/reviewer.js';
import { OTP_SEND_WINDOW_MS, OTP_TTL_MS, customerPhone, decideSend, decideVerify, hashOtp, otpLocked, otpMatches, withinWindow, } from './otp.js';
const customerInclude = { subscriptions: { include: { product: true } } };
const SIGN_UP_TTL_SECONDS = 30 * 60;
export const OTP_CODE = Symbol('OTP_CODE');
let CustomerAuthService = class CustomerAuthService {
    prisma;
    sms;
    now;
    code;
    accessKey;
    refreshSecret;
    reviewer;
    probes = new Map();
    constructor(prisma, sms, now, code) {
        this.prisma = prisma;
        this.sms = sms;
        this.now = now;
        this.code = code;
        const env = loadEnv();
        this.accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
        this.refreshSecret = env.JWT_REFRESH_SECRET;
        this.reviewer = reviewerLogin(env.REVIEWER_CUSTOMER_PHONE, env.REVIEWER_CUSTOMER_CODE, 'REVIEWER_CUSTOMER');
    }
    async requestCode(rawPhone, ip, signUp = false) {
        const phone = customerPhone(rawPhone);
        if (phone === null) {
            throw new HttpException('Enter a valid phone number', 400);
        }
        const now = this.now();
        const decision = await this.sendDecision(phone, ip, now);
        if (!decision.ok) {
            throw this.sendError(decision.reason);
        }
        const customer = await this.prisma.customer.findUnique({ where: { phone } });
        if (customer ? customer.status !== 'ACTIVE' : !signUp) {
            this.markProbe(`phone:${phone}`, now.getTime());
            this.markProbe(`ip:${ip}`, now.getTime());
            throw new NotFoundException('This phone is not registered');
        }
        const code = this.code();
        await this.prisma.otpChallenge.updateMany({
            where: { phone, consumedAt: null },
            data: { consumedAt: now },
        });
        await this.prisma.otpChallenge.create({
            data: {
                id: randomUUID(),
                phone,
                codeHash: hashOtp(this.refreshSecret, phone, code),
                expiresAt: new Date(now.getTime() + OTP_TTL_MS),
                attempts: 0,
                ip,
            },
        });
        const locale = customer?.language === 'UR' ? 'ur' : 'en';
        await this.sms.send({ to: phone, body: smsBody(locale, code) });
        return { sent: true };
    }
    async verify(rawPhone, code) {
        const result = await this.verifyOrSignUp(rawPhone, code);
        if ('signUpToken' in result) {
            throw new NotFoundException('This phone is not registered');
        }
        return result;
    }
    async verifyOrSignUp(rawPhone, code) {
        const phone = customerPhone(rawPhone);
        if (phone === null || !/^\d{6}$/.test(code)) {
            throw new UnauthorizedException('The code is not valid');
        }
        if (reviewerMatches(this.reviewer, phone, code)) {
            const customer = await this.prisma.customer.findUnique({ where: { phone }, include: customerInclude });
            if (!customer || customer.status !== 'ACTIVE') {
                throw new NotFoundException('This phone is not registered');
            }
            return this.issue(customer);
        }
        const challenge = await this.prisma.otpChallenge.findFirst({
            where: { phone, consumedAt: null },
            orderBy: { createdAt: 'desc' },
        });
        const now = this.now();
        const decision = decideVerify({
            exists: challenge !== null,
            expired: challenge !== null && challenge.expiresAt.getTime() <= now.getTime(),
            attempts: challenge?.attempts ?? 0,
            matches: challenge !== null && otpMatches(this.refreshSecret, phone, code, challenge.codeHash),
        });
        if (!decision.ok) {
            if (decision.reason === 'mismatch' && challenge) {
                const attempts = challenge.attempts + 1;
                await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { attempts } });
                if (attempts >= 5) {
                    throw new UnauthorizedException('Too many attempts. Ask for a new code.');
                }
            }
            throw verifyError(decision.reason);
        }
        if (!challenge) {
            throw new UnauthorizedException('The code is not valid');
        }
        await this.prisma.otpChallenge.update({
            where: { id: challenge.id },
            data: { consumedAt: now },
        });
        const customer = await this.prisma.customer.findUnique({ where: { phone }, include: customerInclude });
        if (!customer) {
            return { signUpToken: await this.signUpToken(phone), phone };
        }
        if (customer.status !== 'ACTIVE') {
            throw new NotFoundException('This phone is not registered');
        }
        return this.issue(customer);
    }
    /** The phone a sign-up token was issued for. */
    async signUpPhone(token) {
        try {
            const { payload } = await jwtVerify(token, this.accessKey, { audience: 'signup' });
            if (typeof payload.sub === 'string') {
                return payload.sub;
            }
        }
        catch {
            // Fall through to the same answer for an old, edited, or missing token.
        }
        throw new UnauthorizedException('Confirm your phone number again');
    }
    /** Sign in an account that was just opened with a verified phone. */
    async open(customerId) {
        const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, include: customerInclude });
        if (!customer || customer.status !== 'ACTIVE') {
            throw new NotFoundException('This phone is not registered');
        }
        return this.issue(customer);
    }
    async refresh(raw) {
        const row = await this.prisma.customerSession.findUnique({
            where: { tokenHash: this.hashRefresh(raw) },
        });
        if (!row) {
            throw new UnauthorizedException('Sign in required');
        }
        if (row.revokedAt) {
            await this.prisma.customerSession.updateMany({
                where: { customerId: row.customerId, revokedAt: null },
                data: { revokedAt: this.now() },
            });
            throw new UnauthorizedException('Sign in required');
        }
        if (row.expiresAt.getTime() <= this.now().getTime()) {
            throw new UnauthorizedException('Sign in required');
        }
        const customer = await this.prisma.customer.findUnique({
            where: { id: row.customerId },
            include: customerInclude,
        });
        if (!customer || customer.status !== 'ACTIVE') {
            throw new UnauthorizedException('Sign in required');
        }
        const nextRaw = randomBytes(32).toString('base64url');
        const nextId = randomUUID();
        await this.prisma.$transaction([
            this.prisma.customerSession.update({
                where: { id: row.id },
                data: { revokedAt: this.now(), replacedById: nextId },
            }),
            this.prisma.customerSession.create({
                data: {
                    id: nextId,
                    customerId: customer.id,
                    tokenHash: this.hashRefresh(nextRaw),
                    expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
                },
            }),
        ]);
        return {
            accessToken: await this.signAccess(customer.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: nextRaw,
            customer: toView(customer),
        };
    }
    customerId(header) {
        return this.requireCustomer(header);
    }
    async profile(header) {
        const customerId = await this.customerId(header);
        const customer = await this.prisma.customer.findUnique({
            where: { id: customerId },
            include: customerInclude,
        });
        if (!customer || customer.status !== 'ACTIVE') {
            throw new UnauthorizedException('Sign in required');
        }
        return toView(customer);
    }
    requestDeletion(header) {
        return this.requestData(header, 'DELETION');
    }
    requestExport(header) {
        return this.requestData(header, 'EXPORT');
    }
    async requestData(header, kind) {
        const customerId = await this.requireCustomer(header);
        const existing = await this.prisma.dataRequest.findFirst({
            where: { customerId, kind, status: 'PENDING' },
        });
        if (existing) {
            return { id: existing.id, status: 'PENDING' };
        }
        const created = await this.prisma.dataRequest.create({
            data: { id: randomUUID(), customerId, kind, status: 'PENDING' },
        });
        return { id: created.id, status: 'PENDING' };
    }
    async sendDecision(phone, ip, now) {
        const since = new Date(now.getTime() - OTP_SEND_WINDOW_MS);
        const [latest, phoneSends, ipSends] = await Promise.all([
            this.prisma.otpChallenge.findFirst({ where: { phone }, orderBy: { createdAt: 'desc' } }),
            this.prisma.otpChallenge.count({ where: { phone, createdAt: { gte: since } } }),
            this.prisma.otpChallenge.count({ where: { ip, createdAt: { gte: since } } }),
        ]);
        const probeAt = this.latestProbe(`phone:${phone}`);
        const dbAt = latest ? latest.createdAt.getTime() : null;
        const lastSentAt = dbAt === null && probeAt === null ? null : Math.max(dbAt ?? 0, probeAt ?? 0);
        if (otpLocked(latest, now.getTime())) {
            return { ok: false, reason: 'locked' };
        }
        return decideSend({
            lastSentAt,
            phoneSends: phoneSends + this.probeCount(`phone:${phone}`, now.getTime()),
            ipSends: ipSends + this.probeCount(`ip:${ip}`, now.getTime()),
            now: now.getTime(),
        });
    }
    probeCount(key, now) {
        const recent = withinWindow(this.probes.get(key) ?? [], now, OTP_SEND_WINDOW_MS);
        this.probes.set(key, recent);
        return recent.length;
    }
    markProbe(key, now) {
        const recent = withinWindow(this.probes.get(key) ?? [], now, OTP_SEND_WINDOW_MS);
        recent.push(now);
        this.probes.set(key, recent);
    }
    latestProbe(key) {
        const times = this.probes.get(key);
        if (!times || times.length === 0) {
            return null;
        }
        return times[times.length - 1] ?? null;
    }
    async issue(customer) {
        return {
            accessToken: await this.signAccess(customer.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: await this.issueRefresh(customer.id),
            customer: toView(customer),
        };
    }
    async issueRefresh(customerId) {
        const raw = randomBytes(32).toString('base64url');
        await this.prisma.customerSession.create({
            data: {
                id: randomUUID(),
                customerId,
                tokenHash: this.hashRefresh(raw),
                expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
            },
        });
        return raw;
    }
    signUpToken(phone) {
        const issuedAt = Math.floor(this.now().getTime() / 1000);
        return new SignJWT({})
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(phone)
            .setAudience('signup')
            .setIssuedAt(issuedAt)
            .setExpirationTime(issuedAt + SIGN_UP_TTL_SECONDS)
            .sign(this.accessKey);
    }
    signAccess(customerId) {
        const issuedAt = Math.floor(this.now().getTime() / 1000);
        return new SignJWT({})
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(customerId)
            .setAudience('customer')
            .setIssuedAt(issuedAt)
            .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
            .sign(this.accessKey);
    }
    async requireCustomer(header) {
        const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
        if (token === undefined || token.length === 0) {
            throw new UnauthorizedException('Sign in required');
        }
        try {
            const { payload } = await jwtVerify(token, this.accessKey, { audience: 'customer' });
            if (typeof payload.sub !== 'string') {
                throw new UnauthorizedException('Sign in required');
            }
            return payload.sub;
        }
        catch (error) {
            if (error instanceof UnauthorizedException) {
                throw error;
            }
            throw new UnauthorizedException('Sign in required');
        }
    }
    hashRefresh(raw) {
        return createHmac('sha256', this.refreshSecret).update(`customer:${raw}`).digest('hex');
    }
    sendError(reason) {
        if (reason === 'locked') {
            return new HttpException('Too many wrong codes. Try again in 15 minutes.', 429);
        }
        if (reason === 'cooldown') {
            return new HttpException('Wait a minute before asking for another code', 429);
        }
        if (reason === 'phone') {
            return new HttpException('Too many codes for this phone', 429);
        }
        return new HttpException('Too many codes from this address', 429);
    }
};
CustomerAuthService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(SMS)),
    __param(2, Inject(NOW)),
    __param(3, Inject(OTP_CODE)),
    __metadata("design:paramtypes", [PrismaClient, Object, Function, Function])
], CustomerAuthService);
export { CustomerAuthService };
function smsBody(locale, code) {
    return `${t(locale, 'sms.otp')} ${code}. ${t(locale, 'sms.otpExpiry')}`;
}
function verifyError(reason) {
    if (reason === 'expired') {
        return new UnauthorizedException('This code has expired');
    }
    if (reason === 'locked') {
        return new UnauthorizedException('Too many attempts. Ask for a new code.');
    }
    return new UnauthorizedException('The code is not valid');
}
function toView(customer) {
    return {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        language: customer.language,
        subscriptions: customer.subscriptions.map((subscription) => ({
            id: subscription.id,
            product: subscription.product.name,
            unit: subscription.product.unit,
            qtyPerDay: subscription.qtyPerDay,
            slot: subscription.slot,
            status: subscription.status,
        })),
    };
}
//# sourceMappingURL=customer-auth.service.js.map