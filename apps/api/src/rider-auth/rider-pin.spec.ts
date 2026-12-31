import { HttpException, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import type { Passwords } from '../auth/passwords.js';
import { sendCode } from '../customer-auth/send-code.js';
import { toGraphMessage } from '../providers/graph-message.js';
import { FakeSmsProvider, FakeWhatsAppProvider } from '../providers/fake.js';
import type { SmsProvider, WhatsAppProvider } from '../providers/types.js';
import { PIN_LOCK_MS, PIN_TRIES, RiderAuthService } from './rider-auth.service.js';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://zk:zk@localhost:5432/zk';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-0123456789abcdef';

/** Plain-text "hashes" keep the test fast; the real service uses argon2. */
const passwords: Passwords = { hash: (plain) => Promise.resolve(`hash:${plain}`), verify: (hash, plain) => Promise.resolve(hash === `hash:${plain}`) };

type Rider = { id: string; name: string; phone: string; active: boolean; pinHash: string | null; pinAttempts: number; pinLockedUntil: Date | null };

function setup(options: { pin?: string | null; approved?: boolean; now?: () => Date } = {}) {
  const rider: Rider = { id: 'rid_1', name: 'Ali', phone: '+923001110001', active: true, pinHash: options.pin ? `hash:${options.pin}` : null, pinAttempts: 0, pinLockedUntil: null };
  const device = { id: 'dev_1', approved: options.approved ?? true, revokedAt: null as Date | null };
  const sessions: string[] = [];
  const prisma = {
    rider: {
      findUnique: async () => rider,
      update: async (input: { data: Partial<Rider> }) => Object.assign(rider, input.data),
    },
    riderDevice: { findUnique: async () => device, update: async () => device },
    riderSession: {
      create: async (input: { data: { riderId: string } }) => {
        sessions.push(input.data.riderId);
        return input.data;
      },
    },
  };
  const now = options.now ?? (() => new Date());
  const service = new RiderAuthService(prisma as unknown as PrismaClient, new FakeSmsProvider(), now, () => '123456', passwords);
  return { service, rider, device, sessions };
}

async function riderToken(): Promise<string> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('rid_1')
    .setAudience('rider')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET));
  return `Bearer ${token}`;
}

async function failure(promise: Promise<unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpException) {
      const body = error.getResponse();
      return { status: error.getStatus(), body: typeof body === 'object' ? (body as Record<string, unknown>) : { message: body } };
    }
    throw error;
  }
  throw new Error('expected a failure');
}

describe('rider PIN', () => {
  it('lets a signed-in rider set a PIN, then sign in with it on an approved phone', async () => {
    const { service, rider, sessions } = setup();
    await expect(service.setPin(await riderToken(), '2580')).resolves.toEqual({ hasPin: true });
    expect(rider.pinHash).toBe('hash:2580');
    const result = await service.pinSignIn('03001110001', '2580', 'device-0001');
    expect(result.status).toBe('ACTIVE');
    expect(result.rider.hasPin).toBe(true);
    expect(sessions).toEqual(['rid_1']);
  });

  it('refuses easy PINs and PINs that are not 4 digits', async () => {
    const { service } = setup();
    const token = await riderToken();
    await expect(service.setPin(token, '1111')).rejects.toThrow('harder to guess');
    await expect(service.setPin(token, '1234')).rejects.toThrow('harder to guess');
    await expect(service.setPin(token, '12345')).rejects.toThrow('4 digits');
    await expect(service.setPin(undefined, '2580')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('sends a rider with no PIN, or on a phone staff have not approved, back to the code', async () => {
    expect((await failure(setup({ pin: null }).service.pinSignIn('03001110001', '2580', 'device-0001'))).body.reason).toBe('NO_PIN');
    expect((await failure(setup({ pin: '2580', approved: false }).service.pinSignIn('03001110001', '2580', 'device-0001'))).body.reason).toBe('NEW_DEVICE');
  });

  it('counts wrong PINs down and locks after five, until the lock runs out', async () => {
    let clock = Date.parse('2026-12-31T09:00:00Z');
    const { service, rider } = setup({ pin: '2580', now: () => new Date(clock) });
    const first = await failure(service.pinSignIn('03001110001', '0000', 'device-0001'));
    expect(first).toMatchObject({ status: 401, body: { reason: 'WRONG_PIN', triesLeft: PIN_TRIES - 1 } });
    for (let index = 2; index < PIN_TRIES; index += 1) {
      await failure(service.pinSignIn('03001110001', '0000', 'device-0001'));
    }
    expect((await failure(service.pinSignIn('03001110001', '0000', 'device-0001'))).body.reason).toBe('LOCKED');
    // Even the right PIN waits out the lock.
    expect((await failure(service.pinSignIn('03001110001', '2580', 'device-0001'))).body.reason).toBe('LOCKED');
    clock += PIN_LOCK_MS + 1000;
    await expect(service.pinSignIn('03001110001', '2580', 'device-0001')).resolves.toMatchObject({ status: 'ACTIVE' });
    expect(rider.pinAttempts).toBe(0);
  });
});

describe('sign-in code delivery', () => {
  it('sends the code by SMS and by a WhatsApp template with a copy-code button', async () => {
    const sms = new FakeSmsProvider();
    const whatsapp = new FakeWhatsAppProvider();
    await sendCode({ sms, whatsapp, template: 'zk_sign_in_code' }, { to: '+923001110001', code: '482913', smsBody: 'Your code is 482913', language: 'en' });
    expect(sms.sent.at(-1)).toMatchObject({ to: '+923001110001', body: 'Your code is 482913' });
    expect(whatsapp.sent.at(-1)).toMatchObject({ kind: 'template', name: 'zk_sign_in_code', variables: ['482913'], copyCode: '482913' });
  });

  it('still succeeds when one channel fails, and fails only when both do', async () => {
    const broken = { name: 'broken', send: () => Promise.reject(new Error('down')) } as unknown as SmsProvider;
    const brokenWhatsApp = { name: 'broken', sendTemplate: () => Promise.reject(new Error('down')) } as unknown as WhatsAppProvider;
    const input = { to: '+923001110001', code: '482913', smsBody: 'code', language: 'en' as const };
    await expect(sendCode({ sms: broken, whatsapp: new FakeWhatsAppProvider(), template: 't' }, input)).resolves.toBeUndefined();
    await expect(sendCode({ sms: new FakeSmsProvider(), whatsapp: brokenWhatsApp, template: 't' }, input)).resolves.toBeUndefined();
    await expect(sendCode({ sms: broken, whatsapp: brokenWhatsApp, template: 't' }, input)).rejects.toThrow('could not send the code');
  });

  it('builds the Meta authentication template with the code in the body and the button', () => {
    const message = toGraphMessage({ kind: 'template', to: '+923001110001', name: 'zk_sign_in_code', language: 'en', variables: ['482913'], copyCode: '482913' });
    expect(message).toMatchObject({
      to: '923001110001',
      template: {
        name: 'zk_sign_in_code',
        components: [
          { type: 'body', parameters: [{ type: 'text', text: '482913' }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '482913' }] },
        ],
      },
    });
  });
});
