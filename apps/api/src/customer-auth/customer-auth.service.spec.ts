import { PrismaClient } from '@zk/db';
import { decodeJwt } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeSmsProvider } from '../providers/fake.js';
import { ACCESS_TTL_SECONDS } from '../auth/policy.js';
import { CustomerAuthService } from './customer-auth.service.js';
import { OTP_LOCK_MS, OTP_RESEND_MS, OTP_TTL_MS } from './otp.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://zk:zk@localhost:5432/zk';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';

type Subscription = {
  id: string;
  qtyPerDay: number;
  slot: 'MORNING';
  status: 'ACTIVE';
  product: { name: string; unit: string };
};

type CustomerRow = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  status: 'ACTIVE' | 'INACTIVE';
  subscriptions: Subscription[];
};

type Challenge = {
  id: string;
  phone: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  consumedAt: Date | null;
  ip: string | null;
  createdAt: Date;
};

type Session = {
  id: string;
  customerId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
};

type DataRow = {
  id: string;
  customerId: string;
  kind: 'DELETION';
  status: 'PENDING';
};

type ChallengeWhere = {
  phone?: string;
  ip?: string;
  consumedAt?: null;
  createdAt?: { gte: Date };
};

function matches(row: Challenge, where: ChallengeWhere): boolean {
  if (where.phone !== undefined && row.phone !== where.phone) {
    return false;
  }
  if (where.ip !== undefined && row.ip !== where.ip) {
    return false;
  }
  if (where.consumedAt === null && row.consumedAt !== null) {
    return false;
  }
  if (where.createdAt && row.createdAt.getTime() < where.createdAt.gte.getTime()) {
    return false;
  }
  return true;
}

function setup() {
  const now = { current: new Date() };
  const milk: Subscription = {
    id: 'sub_1',
    qtyPerDay: 2,
    slot: 'MORNING',
    status: 'ACTIVE',
    product: { name: 'Full cream milk', unit: '1L' },
  };
  const customers = new Map<string, CustomerRow>([
    [
      'cust_1',
      {
        id: 'cust_1',
        name: 'Sana',
        phone: '+923001110001',
        language: 'EN',
        status: 'ACTIVE',
        subscriptions: [milk],
      },
    ],
    [
      'cust_2',
      {
        id: 'cust_2',
        name: 'Hira',
        phone: '+923001110002',
        language: 'UR',
        status: 'ACTIVE',
        subscriptions: [],
      },
    ],
    [
      'cust_3',
      {
        id: 'cust_3',
        name: 'Old',
        phone: '+923001110003',
        language: 'EN',
        status: 'INACTIVE',
        subscriptions: [],
      },
    ],
  ]);
  const challenges: Challenge[] = [];
  const sessions: Session[] = [];
  const requests: DataRow[] = [];
  const codes = ['111111', '222222', '333333', '444444', '555555', '666666'];
  let codeIndex = 0;
  const sms = new FakeSmsProvider();

  const prisma = {
    customer: {
      findUnique: async (args: { where: { phone?: string; id?: string } }) => {
        const found = args.where.phone
          ? [...customers.values()].find((row) => row.phone === args.where.phone)
          : customers.get(args.where.id ?? '');
        return found ? structuredClone(found) : null;
      },
    },
    otpChallenge: {
      findFirst: async (args: { where: ChallengeWhere }) => {
        const rows = challenges.filter((row) => matches(row, args.where));
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return rows[0] ?? null;
      },
      count: async (args: { where: ChallengeWhere }) => challenges.filter((row) => matches(row, args.where)).length,
      create: async (args: { data: Omit<Challenge, 'consumedAt' | 'createdAt'> & { consumedAt?: Date | null } }) => {
        const row: Challenge = {
          ...args.data,
          consumedAt: args.data.consumedAt ?? null,
          createdAt: new Date(now.current),
        };
        challenges.push(row);
        return row;
      },
      update: async (args: { where: { id: string }; data: Partial<Challenge> }) => {
        const found = challenges.find((row) => row.id === args.where.id);
        if (!found) {
          throw new Error('missing challenge');
        }
        Object.assign(found, args.data);
        return found;
      },
      updateMany: async (args: { where: ChallengeWhere; data: { consumedAt: Date } }) => {
        let count = 0;
        for (const row of challenges) {
          if (matches(row, args.where)) {
            row.consumedAt = args.data.consumedAt;
            count += 1;
          }
        }
        return { count };
      },
    },
    customerSession: {
      findUnique: async (args: { where: { tokenHash: string } }) =>
        sessions.find((row) => row.tokenHash === args.where.tokenHash) ?? null,
      create: async (args: { data: Omit<Session, 'revokedAt' | 'replacedById'> & Partial<Session> }) => {
        const row: Session = {
          id: args.data.id,
          customerId: args.data.customerId,
          tokenHash: args.data.tokenHash,
          expiresAt: args.data.expiresAt,
          revokedAt: args.data.revokedAt ?? null,
          replacedById: args.data.replacedById ?? null,
        };
        sessions.push(row);
        return row;
      },
      update: async (args: { where: { id: string }; data: Partial<Session> }) => {
        const found = sessions.find((row) => row.id === args.where.id);
        if (!found) {
          throw new Error('missing session');
        }
        Object.assign(found, args.data);
        return found;
      },
      updateMany: async (args: { where: { customerId: string; revokedAt: null }; data: { revokedAt: Date } }) => {
        for (const row of sessions) {
          if (row.customerId === args.where.customerId && row.revokedAt === null) {
            row.revokedAt = args.data.revokedAt;
          }
        }
        return { count: 1 };
      },
    },
    dataRequest: {
      findFirst: async (args: { where: { customerId: string; kind: 'DELETION'; status: 'PENDING' } }) =>
        requests.find(
          (row) =>
            row.customerId === args.where.customerId &&
            row.kind === args.where.kind &&
            row.status === args.where.status,
        ) ?? null,
      create: async (args: { data: DataRow }) => {
        requests.push(args.data);
        return args.data;
      },
    },
    $transaction: async (ops: Promise<unknown>[]) => {
      const results: unknown[] = [];
      for (const op of ops) {
        results.push(await op);
      }
      return results;
    },
  };

  const service = new CustomerAuthService(
    prisma as unknown as PrismaClient,
    sms,
    () => new Date(now.current),
    () => codes[codeIndex++] ?? '999999',
  );

  return {
    service,
    sms,
    get now() {
      return now.current;
    },
    set now(value: Date) {
      now.current = value;
    },
    advance(ms: number) {
      now.current = new Date(now.current.getTime() + ms);
    },
  };
}

describe('CustomerAuthService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  it('texts a 6-digit code to an active customer and leaves the code out of the response', async () => {
    const result = await ctx.service.requestCode('0300 111 0001', '203.0.113.10');
    expect(result).toEqual({ sent: true });
    expect(ctx.sms.sent).toHaveLength(1);
    expect(ctx.sms.sent[0]?.to).toBe('+923001110001');
    expect(ctx.sms.sent[0]?.body).toContain('111111');
    expect(ctx.sms.sent[0]?.body).toContain('5 minutes');
    expect(JSON.stringify(result)).not.toContain('111111');
  });

  it('texts the Urdu line to an Urdu customer', async () => {
    await ctx.service.requestCode('+923001110002', '203.0.113.10');
    expect(ctx.sms.sent[0]?.body).toContain('سائن ان کوڈ');
    expect(ctx.sms.sent[0]?.body).toContain('111111');
  });

  it('does not text an unknown or inactive phone', async () => {
    await expect(ctx.service.requestCode('+923009999999', '203.0.113.10')).rejects.toThrow(
      /not registered/,
    );
    await expect(ctx.service.requestCode('+923001110003', '203.0.113.10')).rejects.toThrow(
      /not registered/,
    );
    expect(ctx.sms.sent).toHaveLength(0);
  });

  it('waits a minute between codes and stops after five in 15 minutes', async () => {
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    await expect(ctx.service.requestCode('+923001110001', '203.0.113.10')).rejects.toThrow(
      /Wait a minute/,
    );
    for (let sent = 1; sent < 5; sent += 1) {
      ctx.advance(OTP_RESEND_MS);
      await ctx.service.requestCode('+923001110001', '203.0.113.10');
    }
    ctx.advance(OTP_RESEND_MS);
    await expect(ctx.service.requestCode('+923001110001', '203.0.113.10')).rejects.toThrow(
      /Too many codes for this phone/,
    );
    await expect(ctx.service.requestCode('+923001110002', '203.0.113.10')).rejects.toThrow(
      /Too many codes from this address/,
    );
  });

  it('limits repeated lookups of a phone that is not registered', async () => {
    for (let sent = 0; sent < 5; sent += 1) {
      await expect(ctx.service.requestCode('+923009999999', '203.0.113.20')).rejects.toThrow(
        /not registered/,
      );
      ctx.advance(OTP_RESEND_MS);
    }
    await expect(ctx.service.requestCode('+923009999999', '203.0.113.20')).rejects.toThrow(
      /Too many codes for this phone/,
    );
    expect(ctx.sms.sent).toHaveLength(0);
  });

  it('signs in an existing customer and rejects the previous code after a resend', async () => {
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    ctx.advance(OTP_RESEND_MS);
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    await expect(ctx.service.verify('+923001110001', '111111')).rejects.toThrow(/not valid/);
    const signed = await ctx.service.verify('+923001110001', '222222');
    const claims = decodeJwt(signed.accessToken);
    expect(claims.aud).toBe('customer');
    expect(claims.sub).toBe('cust_1');
    expect(claims.exp).toBe((claims.iat ?? 0) + ACCESS_TTL_SECONDS);
    expect(signed.customer).toMatchObject({
      name: 'Sana',
      phone: '+923001110001',
      subscriptions: [{ product: 'Full cream milk', unit: '1L', qtyPerDay: 2, slot: 'MORNING' }],
    });
    await expect(ctx.service.profile(`Bearer ${signed.accessToken}`)).resolves.toMatchObject({
      name: 'Sana',
    });
  });

  it('locks the code on the fifth wrong attempt and rejects an expired code', async () => {
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await expect(ctx.service.verify('+923001110001', '000000')).rejects.toThrow(/not valid/);
    }
    await expect(ctx.service.verify('+923001110001', '000000')).rejects.toThrow(/Too many attempts/);
    await expect(ctx.service.verify('+923001110001', '111111')).rejects.toThrow(/Too many attempts/);

    ctx.advance(OTP_RESEND_MS);
    await expect(ctx.service.requestCode('+923001110001', '203.0.113.11')).rejects.toThrow(/15 minutes/);
    ctx.advance(OTP_LOCK_MS);
    await ctx.service.requestCode('+923001110001', '203.0.113.11');
    ctx.advance(OTP_TTL_MS);
    await expect(ctx.service.verify('+923001110001', '222222')).rejects.toThrow(/expired/);
  });

  it('gives a new number a sign-up token instead of a session, and only for the right code', async () => {
    await ctx.service.requestCode('03215550000', '203.0.113.10', true);
    await expect(ctx.service.verifyOrSignUp('+923215550000', '000000')).rejects.toThrow(/not valid/);
    const result = await ctx.service.verifyOrSignUp('+923215550000', '111111');
    if (!('signUpToken' in result)) {
      throw new Error('expected a sign-up token');
    }
    expect(result.phone).toBe('+923215550000');
    await expect(ctx.service.signUpPhone(result.signUpToken)).resolves.toBe('+923215550000');
    await expect(ctx.service.signUpPhone('broken')).rejects.toThrow(/Confirm your phone/);
    await expect(ctx.service.profile(`Bearer ${result.signUpToken}`)).rejects.toThrow(/Sign in required/);
  });

  it('rotates the refresh token and rejects the old one', async () => {
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    const first = await ctx.service.verify('+923001110001', '111111');
    const second = await ctx.service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.customer.name).toBe('Sana');
    await expect(ctx.service.refresh(first.refreshToken)).rejects.toThrow(/Sign in required/);
    await expect(ctx.service.refresh(second.refreshToken)).rejects.toThrow(/Sign in required/);
  });

  it('keeps one pending deletion request', async () => {
    await ctx.service.requestCode('+923001110001', '203.0.113.10');
    const signed = await ctx.service.verify('+923001110001', '111111');
    const header = `Bearer ${signed.accessToken}`;
    const first = await ctx.service.requestDeletion(header);
    const second = await ctx.service.requestDeletion(header);
    const exported = await ctx.service.requestExport(header);
    expect(first.status).toBe('PENDING');
    expect(second).toEqual(first);
    expect(exported.id).not.toBe(first.id);
    await expect(ctx.service.profile(header)).resolves.toMatchObject({ name: 'Sana' });
  });

  it('signs the review phone in with the review code and does not send a text', async () => {
    process.env.REVIEWER_CUSTOMER_PHONE = '+923001110001';
    process.env.REVIEWER_CUSTOMER_CODE = '246810';
    try {
      ctx = setup();
      const session = await ctx.service.verify('03001110001', '246810');
      expect(session.customer.name).toBe('Sana');
      expect(ctx.sms.sent).toHaveLength(0);
      await expect(ctx.service.verify('+923001110002', '246810')).rejects.toThrow(/not valid/);
    } finally {
      delete process.env.REVIEWER_CUSTOMER_PHONE;
      delete process.env.REVIEWER_CUSTOMER_CODE;
    }
  });
});
