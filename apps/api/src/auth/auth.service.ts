import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isPermission, isStaffRole, type Permission, type StaffRole } from '@zk/shared';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { loadEnv } from '../env.js';
import type { AuthUser } from './auth-user.js';
import { NOW } from './now.js';
import { PASSWORDS, type Passwords } from './passwords.js';
import { ACCESS_TTL_SECONDS, LOCK_AFTER_FAILURES, LOCK_MS, REFRESH_TTL_MS } from './policy.js';
import { createTotpSecret, totpUrl, totpValid } from './totp.js';

type UserWithRoles = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  active: boolean;
  totpSecret: string | null;
  totpEnabled: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
  roles: { role: { code: string } }[];
};

export type SignedIn = {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  user: AuthUser;
};

const userInclude = { roles: { include: { role: true } } } as const;

@Injectable()
export class AuthService {
  private readonly accessKey: Uint8Array;
  private readonly refreshSecret: string;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PASSWORDS) private readonly passwords: Passwords,
    @Inject(NOW) private readonly now: () => Date,
  ) {
    const env = loadEnv();
    this.accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    this.refreshSecret = env.JWT_REFRESH_SECRET;
  }

  async login(email: string, password: string, totp: string | undefined): Promise<SignedIn> {
    const user = await this.prisma.user.findUnique({ where: { email }, include: userInclude });
    if (!user || !user.active) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const current = this.now();
    if (user.lockedUntil && user.lockedUntil.getTime() > current.getTime()) {
      throw new UnauthorizedException('Account locked');
    }
    const attemptsSoFar =
      user.lockedUntil && user.lockedUntil.getTime() <= current.getTime() ? 0 : user.failedAttempts;
    const passwordOk = await this.passwords.verify(user.passwordHash, password);
    if (!passwordOk) {
      await this.recordFailure(user.id, attemptsSoFar);
      throw new UnauthorizedException(this.failureMessage(attemptsSoFar + 1));
    }
    if (user.totpEnabled) {
      const secret = user.totpSecret;
      if (secret === null || totp === undefined || !totpValid(secret, totp)) {
        await this.recordFailure(user.id, attemptsSoFar);
        throw new UnauthorizedException(totp === undefined ? 'Sign-in code required' : 'Invalid sign-in code');
      }
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedAttempts: 0, lockedUntil: null },
    });
    return this.issue(user);
  }

  async refresh(raw: string | undefined): Promise<SignedIn> {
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
    const nextRaw = randomBytes(32).toString('base64url');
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

  async logout(raw: string | undefined): Promise<void> {
    if (raw === undefined || raw.length === 0) {
      return;
    }
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashRefresh(raw), revokedAt: null },
      data: { revokedAt: this.now() },
    });
  }

  async authenticate(header: string | undefined): Promise<AuthUser> {
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
    if (token === undefined || token.length === 0) {
      throw new UnauthorizedException('Sign in required');
    }
    let userId: string;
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
    } catch (error) {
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

  async beginTotp(userId: string, email: string): Promise<{ secret: string; url: string }> {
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

  async confirmTotp(userId: string, code: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.totpSecret) {
      throw new BadRequestException('Start sign-in code setup first');
    }
    if (!totpValid(user.totpSecret, code)) {
      throw new UnauthorizedException('Invalid sign-in code');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } });
  }

  async disableTotp(userId: string, code: string): Promise<void> {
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
  }

  private async issue(user: UserWithRoles): Promise<SignedIn> {
    const authUser = await this.toAuthUser(user);
    return {
      accessToken: await this.signAccess(user.id),
      expiresIn: ACCESS_TTL_SECONDS,
      refreshToken: await this.issueRefresh(user.id),
      user: authUser,
    };
  }

  private async issueRefresh(userId: string): Promise<string> {
    const raw = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        id: randomUUID(),
        userId,
        tokenHash: this.hashRefresh(raw),
        expiresAt: new Date(this.now().getTime() + REFRESH_TTL_MS),
      },
    });
    return raw;
  }

  private signAccess(userId: string): Promise<string> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
      .sign(this.accessKey);
  }

  private hashRefresh(raw: string): string {
    return createHmac('sha256', this.refreshSecret).update(raw).digest('hex');
  }

  private async recordFailure(userId: string, attemptsSoFar: number): Promise<void> {
    const failedAttempts = attemptsSoFar + 1;
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedAttempts,
        lockedUntil:
          failedAttempts >= LOCK_AFTER_FAILURES ? new Date(this.now().getTime() + LOCK_MS) : null,
      },
    });
  }

  private failureMessage(attempts: number): string {
    return attempts >= LOCK_AFTER_FAILURES ? 'Account locked' : 'Invalid email or password';
  }

  private async toAuthUser(user: UserWithRoles): Promise<AuthUser> {
    const roles = user.roles.map((row) => row.role.code).filter(isStaffRole);
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      roles,
      permissions: await this.permissionsFor(roles),
    };
  }

  private async permissionsFor(roles: StaffRole[]): Promise<Permission[]> {
    if (roles.length === 0) {
      return [];
    }
    const rows = await this.prisma.rolePermission.findMany({
      where: { role: { code: { in: roles } } },
      include: { permission: true },
    });
    const granted = new Set<Permission>();
    for (const row of rows) {
      if (isPermission(row.permission.code)) {
        granted.add(row.permission.code);
      }
    }
    return [...granted];
  }
}

function blockedAudience(audience: unknown): boolean {
  const values = Array.isArray(audience) ? audience : [audience];
  return values.includes('customer') || values.includes('rider');
}
