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
import { BadRequestException, Inject, Injectable, Optional, UnauthorizedException, } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isPermission, isStaffRole } from '@zk/shared';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { loadEnv } from '../env.js';
import { NOW } from './now.js';
import { PASSWORDS } from './passwords.js';
import { ACCESS_TTL_SECONDS, LOCK_AFTER_FAILURES, LOCK_MS, REFRESH_TTL_MS, SESSION_PREFIX } from './policy.js';
import { RecoveryService } from './recovery.service.js';
import { createTotpSecret, totpUrl, totpValid } from './totp.js';
const userInclude = { roles: { include: { role: true } } };
let AuthService = class AuthService {
    prisma;
    passwords;
    now;
    recovery;
    accessKey;
    refreshSecret;
    constructor(prisma, passwords, now, recovery) {
        this.prisma = prisma;
        this.passwords = passwords;
        this.now = now;
        this.recovery = recovery;
        const env = loadEnv();
        this.accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
        this.refreshSecret = env.JWT_REFRESH_SECRET;
    }
    async login(email, password, totp, options = {}) {
        const user = await this.prisma.user.findUnique({ where: { email }, include: userInclude });
        if (!user || !user.active) {
            throw new UnauthorizedException('Invalid email or password');
        }
        const current = this.now();
        if (user.lockedUntil && user.lockedUntil.getTime() > current.getTime()) {
            throw locked(user.lockedUntil);
        }
        const attemptsSoFar = user.lockedUntil && user.lockedUntil.getTime() <= current.getTime() ? 0 : user.failedAttempts;
        const passwordOk = await this.passwords.verify(user.passwordHash, password);
        if (!passwordOk) {
            const until = await this.recordFailure(user.id, attemptsSoFar);
            throw until ? locked(until) : new UnauthorizedException('Invalid email or password');
        }
        if (user.totpEnabled && !(await this.recovery?.trusted(user.id, options.trustToken))) {
            const secret = user.totpSecret;
            if (totp === undefined && options.backupCode === undefined) {
                // The password was right, so asking for the second step is not a failed attempt.
                throw new UnauthorizedException('Sign-in code required');
            }
            const passed = options.backupCode !== undefined
                ? ((await this.recovery?.useBackupCode(user.id, options.backupCode)) ?? false)
                : secret !== null && totp !== undefined && totpValid(secret, totp);
            if (!passed) {
                const until = await this.recordFailure(user.id, attemptsSoFar);
                throw until ? locked(until) : new UnauthorizedException('Invalid sign-in code');
            }
        }
        await this.prisma.user.update({
            where: { id: user.id },
            data: { failedAttempts: 0, lockedUntil: null },
        });
        const signedIn = await this.issue(user, options);
        if (user.totpEnabled && options.trustDevice && this.recovery) {
            return { ...signedIn, trustToken: await this.recovery.trust(user.id) };
        }
        return signedIn;
    }
    async refresh(raw, client = {}) {
        if (raw === undefined || raw.length === 0) {
            throw new UnauthorizedException('Sign in required');
        }
        const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: this.hashRefresh(raw) } });
        if (!row) {
            throw new UnauthorizedException('Sign in required');
        }
        if (row.revokedAt) {
            await this.prisma.refreshToken.updateMany({
                where: { userId: row.userId, revokedAt: null },
                data: { revokedAt: this.now() },
            });
            throw new UnauthorizedException('Sign in required');
        }
        if (row.expiresAt.getTime() <= this.now().getTime()) {
            throw new UnauthorizedException('Sign in required');
        }
        const user = await this.prisma.user.findUnique({
            where: { id: row.userId },
            include: userInclude,
        });
        if (!user || !user.active) {
            throw new UnauthorizedException('Sign in required');
        }
        const nextRaw = newRefresh(!raw.startsWith(SESSION_PREFIX));
        const nextId = randomUUID();
        await this.prisma.$transaction([
            this.prisma.refreshToken.update({
                where: { id: row.id },
                data: { revokedAt: this.now(), replacedById: nextId },
            }),
            this.prisma.refreshToken.create({
                data: {
                    id: nextId,
                    userId: user.id,
                    tokenHash: this.hashRefresh(nextRaw),
                    ...clientRow(client),
                    expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
                },
            }),
        ]);
        const authUser = await this.toAuthUser(user);
        return {
            accessToken: await this.signAccess(user.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: nextRaw,
            user: authUser,
        };
    }
    async logout(raw) {
        if (raw === undefined || raw.length === 0) {
            return;
        }
        await this.prisma.refreshToken.updateMany({
            where: { tokenHash: this.hashRefresh(raw), revokedAt: null },
            data: { revokedAt: this.now() },
        });
    }
    async authenticate(header) {
        const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
        if (token === undefined || token.length === 0) {
            throw new UnauthorizedException('Sign in required');
        }
        let userId;
        try {
            const { payload } = await jwtVerify(token, this.accessKey);
            if (typeof payload.sub !== 'string') {
                throw new Error('missing subject');
            }
            const audience = payload.aud;
            if (blockedAudience(audience)) {
                throw new UnauthorizedException('Sign in required');
            }
            userId = payload.sub;
        }
        catch (error) {
            if (error instanceof UnauthorizedException) {
                throw error;
            }
            throw new UnauthorizedException('Sign in required');
        }
        const user = await this.prisma.user.findUnique({ where: { id: userId }, include: userInclude });
        if (!user || !user.active) {
            throw new UnauthorizedException('Sign in required');
        }
        return this.toAuthUser(user);
    }
    async totpOn(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { totpEnabled: true } });
        return user?.totpEnabled ?? false;
    }
    async beginTotp(userId, email) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new UnauthorizedException('Sign in required');
        }
        if (user.totpEnabled) {
            throw new BadRequestException('Sign-in code is already on');
        }
        const secret = createTotpSecret();
        await this.prisma.user.update({
            where: { id: userId },
            data: { totpSecret: secret, totpEnabled: false },
        });
        return { secret, url: totpUrl(email, secret) };
    }
    async confirmTotp(userId, code) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user?.totpSecret) {
            throw new BadRequestException('Start sign-in code setup first');
        }
        if (!totpValid(user.totpSecret, code)) {
            throw new UnauthorizedException('Invalid sign-in code');
        }
        await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } });
    }
    async disableTotp(userId, code) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user?.totpEnabled || !user.totpSecret) {
            throw new BadRequestException('Sign-in code is not on');
        }
        if (!totpValid(user.totpSecret, code)) {
            throw new UnauthorizedException('Invalid sign-in code');
        }
        await this.prisma.user.update({
            where: { id: userId },
            data: { totpEnabled: false, totpSecret: null },
        });
        await this.recovery?.forgetSecondStep(userId);
    }
    async issue(user, options) {
        const authUser = await this.toAuthUser(user);
        return {
            accessToken: await this.signAccess(user.id),
            expiresIn: ACCESS_TTL_SECONDS,
            refreshToken: await this.issueRefresh(user.id, options),
            user: authUser,
        };
    }
    async issueRefresh(userId, options) {
        const raw = newRefresh(options.keep !== false);
        await this.prisma.refreshToken.create({
            data: {
                id: randomUUID(),
                userId,
                tokenHash: this.hashRefresh(raw),
                ...clientRow(options),
                expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
            },
        });
        return raw;
    }
    signAccess(userId) {
        const issuedAt = Math.floor(this.now().getTime() / 1000);
        return new SignJWT({})
            .setProtectedHeader({ alg: 'HS256' })
            .setSubject(userId)
            .setIssuedAt(issuedAt)
            .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
            .sign(this.accessKey);
    }
    hashRefresh(raw) {
        return createHmac('sha256', this.refreshSecret).update(raw).digest('hex');
    }
    async recordFailure(userId, attemptsSoFar) {
        const failedAttempts = attemptsSoFar + 1;
        const lockedUntil = failedAttempts >= LOCK_AFTER_FAILURES ? new Date(this.now().getTime() + LOCK_MS) : null;
        await this.prisma.user.update({
            where: { id: userId },
            data: {
                failedAttempts,
                lockedUntil,
            },
        });
        return lockedUntil;
    }
    async toAuthUser(user) {
        const roles = user.roles.map((row) => row.role.code).filter(isStaffRole);
        return {
            id: user.id,
            email: user.email,
            name: user.name,
            roles,
            permissions: await this.permissionsFor(roles),
        };
    }
    async permissionsFor(roles) {
        if (roles.length === 0) {
            return [];
        }
        const rows = await this.prisma.rolePermission.findMany({
            where: { role: { code: { in: roles } } },
            include: { permission: true },
        });
        const granted = new Set();
        for (const row of rows) {
            if (isPermission(row.permission.code)) {
                granted.add(row.permission.code);
            }
        }
        return [...granted];
    }
};
AuthService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(PASSWORDS)),
    __param(2, Inject(NOW)),
    __param(3, Optional()),
    __param(3, Inject(RecoveryService)),
    __metadata("design:paramtypes", [PrismaClient, Object, Function, RecoveryService])
], AuthService);
export { AuthService };
function locked(until) {
    return new UnauthorizedException({ statusCode: 401, message: 'Account locked', lockedUntil: until.toISOString() });
}
function newRefresh(keep) {
    return `${keep ? '' : SESSION_PREFIX}${randomBytes(32).toString('base64url')}`;
}
function clientRow(client) {
    return {
        ...(client.ip ? { ip: client.ip } : {}),
        ...(client.userAgent ? { userAgent: client.userAgent.slice(0, 300) } : {}),
    };
}
function blockedAudience(audience) {
    const values = Array.isArray(audience) ? audience : [audience];
    return values.includes('customer') || values.includes('rider');
}
//# sourceMappingURL=auth.service.js.map