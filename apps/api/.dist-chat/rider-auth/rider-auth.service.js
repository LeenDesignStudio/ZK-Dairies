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
import { ACCESS_TTL_SECONDS, REFRESH_TTL_MS } from '../auth/policy.js';
import { NOW } from '../auth/now.js';
import { loadEnv } from '../env.js';
import { reviewerLogin, reviewerMatches } from '../handover/reviewer.js';
import { OTP_SEND_WINDOW_MS, OTP_TTL_MS, customerPhone, decideSend, decideVerify, hashOtp, otpMatches, withinWindow, } from '../customer-auth/otp.js';
import { SMS } from '../providers/tokens.js';
export const RIDER_CODE = Symbol('RIDER_CODE');
const PENDING_AUDIENCE = 'rider-pending';
const PENDING_TTL_SECONDS = 24 * 60 * 60;
let RiderAuthService = class RiderAuthService {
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
        this.reviewer = reviewerLogin(env.REVIEWER_RIDER_PHONE, env.REVIEWER_RIDER_CODE, 'REVIEWER_RIDER');
    }
    async requestCode(rawPhone, ip) {
        const phone = customerPhone(rawPhone);
        if (phone === null) {
            throw new HttpException('Enter a valid phone number', 400);
        }
        const now = this.now();
        const decision = await this.sendDecision(phone, ip, now);
        if (!decision.ok) {
            throw sendError(decision.reason);
        }
        const rider = await this.prisma.rider.findUnique({ where: { phone } });
        if (!rider || !rider.active) {
            this.markProbe(`phone:${phone}`, now.getTime());
            this.markProbe(`ip:${ip}`, now.getTime());
            throw new NotFoundException('This phone is not registered');
        }
        const code = this.code();
        await this.prisma.otpChallenge.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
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
        await this.sms.send({ to: phone, body: `${t('en', 'sms.otp')} ${code}. ${t('en', 'sms.otpExpiry')}` });
        return { sent: true };
    }
    async verify(rawPhone, code, deviceId, details = {}) {
        const phone = customerPhone(rawPhone);
        if (phone === null || !/^\d{6}$/.test(code) || !validDevice(deviceId)) {
            throw new UnauthorizedException('The code is not valid');
        }
        if (reviewerMatches(this.reviewer, phone, code)) {
            const rider = await this.prisma.rider.findUnique({ where: { phone } });
            if (!rider || !rider.active) {
                throw new NotFoundException('This phone is not registered');
            }
            await this.prisma.riderDevice.upsert({
                where: { riderId_deviceId: { riderId: rider.id, deviceId } },
                create: { riderId: rider.id, deviceId, approved: true, ...details },
                update: { approved: true, revokedAt: null, ...details },
            });
            return this.issue(rider);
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
        await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: now } });
        const rider = await this.prisma.rider.findUnique({ where: { phone } });
        if (!rider || !rider.active) {
            throw new NotFoundException('This phone is not registered');
        }
        const device = await this.prisma.riderDevice.upsert({
            where: { riderId_deviceId: { riderId: rider.id, deviceId } },
            create: { riderId: rider.id, deviceId, approved: false, lastSeenAt: now, ...details },
            update: { lastSeenAt: now, ...details },
        });
        if (!device.approved || device.revokedAt) {
            return { status: 'PENDING', pendingToken: await this.signPending(rider.id, deviceId) };
        }
        return this.issue(rider);
    }
    /** A waiting phone asks whether staff have approved it. */
    async checkDevice(pendingToken) {
        const { riderId, deviceId } = await this.readPending(pendingToken);
        const device = await this.prisma.riderDevice.findUnique({
            where: { riderId_deviceId: { riderId, deviceId } },
            include: { rider: true },
        });
        if (!device || !device.rider.active) {
            throw new UnauthorizedException('Sign in required');
        }
        if (!device.approved || device.revokedAt) {
            return { status: 'PENDING', pendingToken };
        }
        return this.issue(device.rider);
    }
    async refresh(raw, deviceId) {
        const row = await this.prisma.riderSession.findUnique({ where: { tokenHash: this.hashRefresh(raw) } });
        if (!row || row.revokedAt || row.expiresAt.getTime() <= this.now().getTime()) {
            if (row?.revokedAt) {
                await this.prisma.riderSession.updateMany({
                    where: { riderId: row.riderId, revokedAt: null },
                    data: { revokedAt: this.now() },
                });
            }
            throw new UnauthorizedException('Sign in required');
        }
        const rider = await this.prisma.rider.findUnique({ where: { id: row.riderId } });
        if (!rider || !rider.active) {
            throw new UnauthorizedException('Sign in required');
        }
        await this.seenDevice(rider.id, deviceId);
        const nextRaw = randomBytes(32).toString('base64url');
        const nextId = randomUUID();
        await this.prisma.$transaction([
            this.prisma.riderSession.update({ where: { id: row.id }, data: { revokedAt: this.now(), replacedById: nextId } }),
            this.prisma.riderSession.create({
                data: {
                    id: nextId,
                    riderId: rider.id,
                    tokenHash: this.hashRefresh(nextRaw),
                    expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
                },
            }),
        ]);
        return {
            status: 'ACTIVE',
            accessToken: await this.signAccess(rider.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: nextRaw,
            rider: view(rider),
        };
    }
    async approve(id, staffId) {
        const device = await this.prisma.riderDevice.findUnique({ where: { id } });
        if (!device) {
            throw new NotFoundException('Device not found');
        }
        await this.prisma.riderDevice.update({ where: { id }, data: { approved: true, approvedAt: this.now(), approvedById: staffId ?? null, revokedAt: null } });
        return { id, approved: true };
    }
    async riderId(header) {
        const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
        if (token === undefined || token.length === 0) {
            throw new UnauthorizedException('Sign in required');
        }
        try {
            const { payload } = await jwtVerify(token, this.accessKey, { audience: 'rider' });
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
    /** Note that the phone is in use. A phone staff have revoked cannot renew its session. */
    async seenDevice(riderId, deviceId) {
        if (!deviceId) {
            return;
        }
        const device = await this.prisma.riderDevice.findUnique({ where: { riderId_deviceId: { riderId, deviceId } } });
        if (!device?.approved || device.revokedAt) {
            throw new UnauthorizedException('Sign in required');
        }
        await this.prisma.riderDevice.update({ where: { id: device.id }, data: { lastSeenAt: this.now() } });
    }
    signPending(riderId, deviceId) {
        const issuedAt = Math.floor(this.now().getTime() / 1000);
        return new SignJWT({ deviceId })
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(riderId)
            .setAudience(PENDING_AUDIENCE)
            .setIssuedAt(issuedAt)
            .setExpirationTime(issuedAt + PENDING_TTL_SECONDS)
            .sign(this.accessKey);
    }
    async readPending(token) {
        const verified = await jwtVerify(token, this.accessKey, { audience: PENDING_AUDIENCE }).catch(() => null);
        const riderId = verified?.payload.sub;
        const deviceId = verified?.payload.deviceId;
        if (typeof riderId !== 'string' || typeof deviceId !== 'string') {
            throw new UnauthorizedException('Sign in required');
        }
        return { riderId, deviceId };
    }
    async issue(rider) {
        return {
            status: 'ACTIVE',
            accessToken: await this.signAccess(rider.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: await this.issueRefresh(rider.id),
            rider: view(rider),
        };
    }
    async issueRefresh(riderId) {
        const raw = randomBytes(32).toString('base64url');
        await this.prisma.riderSession.create({
            data: {
                id: randomUUID(),
                riderId,
                tokenHash: this.hashRefresh(raw),
                expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
            },
        });
        return raw;
    }
    signAccess(riderId) {
        const issuedAt = Math.floor(this.now().getTime() / 1000);
        return new SignJWT({})
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(riderId)
            .setAudience('rider')
            .setIssuedAt(issuedAt)
            .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
            .sign(this.accessKey);
    }
    hashRefresh(raw) {
        return createHmac('sha256', this.refreshSecret).update(`rider:${raw}`).digest('hex');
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
};
RiderAuthService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(SMS)),
    __param(2, Inject(NOW)),
    __param(3, Inject(RIDER_CODE)),
    __metadata("design:paramtypes", [PrismaClient, Object, Function, Function])
], RiderAuthService);
export { RiderAuthService };
function view(rider) {
    return { id: rider.id, name: rider.name, phone: rider.phone };
}
function validDevice(value) {
    return value.trim().length >= 8 && value.trim().length <= 64;
}
function sendError(reason) {
    if (reason === 'cooldown') {
        return new HttpException('Wait a minute before asking for another code', 429);
    }
    return new HttpException('Too many codes. Try again later.', 429);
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
//# sourceMappingURL=rider-auth.service.js.map