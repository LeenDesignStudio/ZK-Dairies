import { PrismaClient } from '@zk/db';
import { ROLE_PERMISSIONS, isStaffRole } from '@zk/shared';
import { SignJWT, decodeJwt } from 'jose';
import { Secret, TOTP } from 'otpauth';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCESS_TTL_SECONDS, LOCK_MS } from './policy.js';
import { AuthService } from './auth.service.js';
import type { Passwords } from './passwords.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://zk:zk@localhost:5432/zk';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';

type UserRow = {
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

type TokenRow = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
};

const passwords: Passwords = {
  hash: (plain) => Promise.resolve(`hash:${plain}`),
  verify: (hash, plain) => Promise.resolve(hash === `hash:${plain}`),
};

function setup(): { service: AuthService; user: UserRow; now: Date } {
  const now = { current: new Date() };
  const user: UserRow = {
    id: 'user_1',
    email: 'dispatcher@zk.test',
    name: 'Dispatcher',
    passwordHash: 'hash:secret-pass',
    active: true,
    totpSecret: null,
    totpEnabled: false,
    failedAttempts: 0,
    lockedUntil: null,
    roles: [{ role: { code: 'DISPATCHER' } }],
  };
  const users = new Map<string, UserRow>([[user.id, user]]);
  const tokens: TokenRow[] = [];
  const prisma = {
    user: {
      findUnique: async (args: { where: { email?: string; id?: string } }) => {
        const found = args.where.email
          ? [...users.values()].find((row) => row.email === args.where.email)
          : users.get(args.where.id ?? '');
        return found ? structuredClone(found) : null;
      },
      update: async (args: { where: { id: string }; data: Partial<UserRow> }) => {
        const found = users.get(args.where.id);
        if (!found) {
          throw new Error('missing user');
        }
        Object.assign(found, args.data);
        return structuredClone(found);
      },
    },
    refreshToken: {
      findUnique: async (args: { where: { tokenHash: string } }) =>
        tokens.find((row) => row.tokenHash === args.where.tokenHash) ?? null,
      create: async (args: { data: TokenRow }) => {
        const row: TokenRow = {
          ...args.data,
          revokedAt: args.data.revokedAt ?? null,
          replacedById: args.data.replacedById ?? null,
        };
        tokens.push(row);
        return row;
      },
      update: async (args: { where: { id: string }; data: Partial<TokenRow> }) => {
        const found = tokens.find((row) => row.id === args.where.id);
        if (!found) {
          throw new Error('missing token');
        }
        Object.assign(found, args.data);
        return found;
      },
      updateMany: async (args: {
        where: { userId?: string; tokenHash?: string; revokedAt: null };
        data: { revokedAt: Date };
      }) => {
        for (const row of tokens) {
          const sameUser = args.where.userId === undefined || row.userId === args.where.userId;
          const sameHash = args.where.tokenHash === undefined || row.tokenHash === args.where.tokenHash;
          if (sameUser && sameHash && row.revokedAt === null) {
            row.revokedAt = args.data.revokedAt;
          }
        }
        return { count: 1 };
      },
    },
    rolePermission: {
      findMany: async (args: { where: { role: { code: { in: string[] } } } }) =>
        args.where.role.code.in.flatMap((code) => {
          if (!isStaffRole(code)) {
            return [];
          }
          return ROLE_PERMISSIONS[code].map((permission) => ({ permission: { code: permission } }));
        }),
    },
    $transaction: async (ops: Promise<unknown>[]) => {
      const results: unknown[] = [];
      for (const op of ops) {
        results.push(await op);
      }
      return results;
    },
  };

  const service = new AuthService(
    prisma as unknown as PrismaClient,
    passwords,
    () => new Date(now.current),
  );
  return {
    service,
    user,
    get now() {
      return now.current;
    },
    set now(value: Date) {
      now.current = value;
    },
  };
}

describe('AuthService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('signs an access token that expires in 15 minutes', async () => {
    const result = await ctx.service.login(ctx.user.email, 'secret-pass', undefined);
    const claims = decodeJwt(result.accessToken);
    expect(claims.sub).toBe(ctx.user.id);
    expect(claims.exp).toBe((claims.iat ?? 0) + ACCESS_TTL_SECONDS);
    expect(result.user.permissions).toContain('deliveries.write');
    expect(result.user.permissions).not.toContain('billing.write');
  });

  it('locks the account on the fifth failure and allows a later correct password', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await expect(ctx.service.login(ctx.user.email, 'wrong', undefined)).rejects.toThrow(
        /Invalid email or password/,
      );
    }
    await expect(ctx.service.login(ctx.user.email, 'wrong', undefined)).rejects.toThrow(/Account locked/);
    await expect(ctx.service.login(ctx.user.email, 'secret-pass', undefined)).rejects.toThrow(
      /Account locked/,
    );

    ctx.now = new Date(ctx.now.getTime() + LOCK_MS);
    await expect(ctx.service.login(ctx.user.email, 'secret-pass', undefined)).resolves.toMatchObject({
      user: { email: ctx.user.email },
    });
  });

  it('requires a valid sign-in code when TOTP is on', async () => {
    const secret = new Secret({ size: 20 }).base32;
    ctx.user.totpEnabled = true;
    ctx.user.totpSecret = secret;
    const code = new TOTP({
      issuer: 'ZK Premier Dairies',
      label: 'staff',
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    }).generate();

    await expect(ctx.service.login(ctx.user.email, 'secret-pass', undefined)).rejects.toThrow(
      /Sign-in code required/,
    );
    await expect(ctx.service.login(ctx.user.email, 'secret-pass', code)).resolves.toMatchObject({
      user: { id: ctx.user.id },
    });
  });

  it('accepts a staff access token and rejects a customer token', async () => {
    const signed = await ctx.service.login(ctx.user.email, 'secret-pass', undefined);
    await expect(ctx.service.authenticate(`Bearer ${signed.accessToken}`)).resolves.toMatchObject({
      id: ctx.user.id,
    });
    const customerToken = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ctx.user.id)
      .setAudience('customer')
      .setIssuedAt(Math.floor(ctx.now.getTime() / 1000))
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));
    await expect(ctx.service.authenticate(`Bearer ${customerToken}`)).rejects.toThrow(/Sign in required/);
    const riderToken = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ctx.user.id)
      .setAudience('rider')
      .setIssuedAt(Math.floor(ctx.now.getTime() / 1000))
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));
    await expect(ctx.service.authenticate(`Bearer ${riderToken}`)).rejects.toThrow(/Sign in required/);
  });

  it('rejects a reused refresh token and revokes the replacement', async () => {
    const first = await ctx.service.login(ctx.user.email, 'secret-pass', undefined);
    const second = await ctx.service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);

    await expect(ctx.service.refresh(first.refreshToken)).rejects.toThrow(/Sign in required/);
    await expect(ctx.service.refresh(second.refreshToken)).rejects.toThrow(/Sign in required/);
  });
});
