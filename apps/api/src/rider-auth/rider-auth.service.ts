import { BadRequestException, HttpException, Inject, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_MS } from '../auth/policy.js';
import { NOW } from '../auth/now.js';
import { loadEnv } from '../env.js';
import { reviewerLogin, reviewerMatches, type ReviewerLogin } from '../handover/reviewer.js';
import {
  OTP_SEND_WINDOW_MS,
  OTP_TTL_MS,
  customerPhone,
  decideSend,
  decideVerify,
  hashOtp,
  otpMatches,
  withinWindow,
} from '../customer-auth/otp.js';
import { PASSWORDS, type Passwords } from '../auth/passwords.js';
import { sendCode } from '../customer-auth/send-code.js';
import { SMS, WHATSAPP } from '../providers/tokens.js';
import type { SmsProvider, WhatsAppProvider } from '../providers/types.js';

export const RIDER_CODE = Symbol('RIDER_CODE');

export type RiderView = { id: string; name: string; phone: string; hasPin: boolean };
type RiderRow = { id: string; name: string; phone: string; pinHash?: string | null };

/** Wrong PINs in a row before the PIN locks, and for how long. */
export const PIN_TRIES = 5;
export const PIN_LOCK_MS = 15 * 60 * 1000;

export type RiderSessionResult = {
  status: 'ACTIVE';
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  rider: RiderView;
};

/** The token lets this phone ask again without a new code. It opens nothing until staff approve the phone. */
export type RiderVerifyResult = RiderSessionResult | { status: 'PENDING'; pendingToken: string };

export type DeviceDetails = { model?: string; platform?: string };

const PENDING_AUDIENCE = 'rider-pending';
const PENDING_TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class RiderAuthService {
  private readonly accessKey: Uint8Array;
  private readonly refreshSecret: string;
  private readonly reviewer: ReviewerLogin | null;
  private readonly probes = new Map<string, number[]>();
  private readonly otpTemplate: string;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(SMS) private readonly sms: SmsProvider,
    @Inject(NOW) private readonly now: () => Date,
    @Inject(RIDER_CODE) private readonly code: () => string,
    @Optional() @Inject(PASSWORDS) private readonly passwords?: Passwords,
    @Optional() @Inject(WHATSAPP) private readonly whatsapp?: WhatsAppProvider,
  ) {
    const env = loadEnv();
    this.accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    this.refreshSecret = env.JWT_REFRESH_SECRET;
    this.reviewer = reviewerLogin(env.REVIEWER_RIDER_PHONE, env.REVIEWER_RIDER_CODE, 'REVIEWER_RIDER');
    this.otpTemplate = env.WHATSAPP_OTP_TEMPLATE;
  }

  async requestCode(rawPhone: string, ip: string): Promise<{ sent: true }> {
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
    await sendCode(
      { sms: this.sms, whatsapp: this.whatsapp, template: this.otpTemplate },
      { to: phone, code, smsBody: `${t('en', 'sms.otp')} ${code}. ${t('en', 'sms.otpExpiry')}`, language: 'en' },
    );
    return { sent: true };
  }

  /**
   * Sign in with the PIN on a phone staff have approved. A phone that is new, revoked, or a rider with no PIN yet must
   * sign in with a code first. Five wrong PINs lock it for 15 minutes.
   */
  async pinSignIn(rawPhone: string, pin: string, deviceId: string): Promise<RiderSessionResult> {
    const phone = customerPhone(rawPhone);
    if (phone === null || !/^\d{4}$/.test(pin) || !validDevice(deviceId) || !this.passwords) {
      throw new UnauthorizedException('The PIN is not valid');
    }
    const rider = await this.prisma.rider.findUnique({ where: { phone } });
    if (!rider || !rider.active) {
      throw new UnauthorizedException('The PIN is not valid');
    }
    if (!rider.pinHash) {
      throw new HttpException({ statusCode: 409, message: 'Sign in with a code first to set your PIN', reason: 'NO_PIN' }, 409);
    }
    const now = this.now();
    if (rider.pinLockedUntil && rider.pinLockedUntil.getTime() > now.getTime()) {
      throw new HttpException({ statusCode: 429, message: 'Too many wrong PINs. Sign in with a code, or try again in 15 minutes.', reason: 'LOCKED' }, 429);
    }
    const device = await this.prisma.riderDevice.findUnique({ where: { riderId_deviceId: { riderId: rider.id, deviceId } } });
    if (!device?.approved || device.revokedAt) {
      throw new HttpException({ statusCode: 409, message: 'Sign in with a code on this phone first', reason: 'NEW_DEVICE' }, 409);
    }
    if (!(await this.passwords.verify(rider.pinHash, pin))) {
      const attempts = (rider.pinAttempts ?? 0) + 1;
      const locked = attempts >= PIN_TRIES;
      await this.prisma.rider.update({
        where: { id: rider.id },
        data: locked ? { pinAttempts: 0, pinLockedUntil: new Date(now.getTime() + PIN_LOCK_MS) } : { pinAttempts: attempts },
      });
      if (locked) {
        throw new HttpException({ statusCode: 429, message: 'Too many wrong PINs. Sign in with a code, or try again in 15 minutes.', reason: 'LOCKED' }, 429);
      }
      throw new HttpException({ statusCode: 401, message: 'Wrong PIN', reason: 'WRONG_PIN', triesLeft: PIN_TRIES - attempts }, 401);
    }
    await this.prisma.rider.update({ where: { id: rider.id }, data: { pinAttempts: 0, pinLockedUntil: null } });
    await this.prisma.riderDevice.update({ where: { id: device.id }, data: { lastSeenAt: now } });
    return this.issue(rider);
  }

  /** A signed-in rider sets or changes their 4-digit PIN. */
  async setPin(header: string | undefined, pin: string): Promise<{ hasPin: true }> {
    const riderId = await this.riderId(header);
    if (!/^\d{4}$/.test(pin) || !this.passwords) {
      throw new BadRequestException('pin: use 4 digits');
    }
    if (/^(\d)\1{3}$/.test(pin) || pin === '1234' || pin === '4321') {
      throw new BadRequestException('pin: pick a PIN that is harder to guess');
    }
    await this.prisma.rider.update({ where: { id: riderId }, data: { pinHash: await this.passwords.hash(pin), pinAttempts: 0, pinLockedUntil: null } });
    return { hasPin: true };
  }

  async verify(rawPhone: string, code: string, deviceId: string, details: DeviceDetails = {}): Promise<RiderVerifyResult> {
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
    if (rider.pinLockedUntil || rider.pinAttempts) {
      // Proving the phone with a code unlocks the PIN.
      await this.prisma.rider.update({ where: { id: rider.id }, data: { pinAttempts: 0, pinLockedUntil: null } });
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
  async checkDevice(pendingToken: string): Promise<RiderVerifyResult> {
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

  async refresh(raw: string, deviceId?: string): Promise<RiderSessionResult> {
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

  async approve(id: string, staffId?: string): Promise<{ id: string; approved: true }> {
    const device = await this.prisma.riderDevice.findUnique({ where: { id } });
    if (!device) {
      throw new NotFoundException('Device not found');
    }
    await this.prisma.riderDevice.update({ where: { id }, data: { approved: true, approvedAt: this.now(), approvedById: staffId ?? null, revokedAt: null } });
    return { id, approved: true };
  }

  async riderId(header: string | undefined): Promise<string> {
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
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Sign in required');
    }
  }

  /** Note that the phone is in use. A phone staff have revoked cannot renew its session. */
  private async seenDevice(riderId: string, deviceId: string | undefined): Promise<void> {
    if (!deviceId) {
      return;
    }
    const device = await this.prisma.riderDevice.findUnique({ where: { riderId_deviceId: { riderId, deviceId } } });
    if (!device?.approved || device.revokedAt) {
      throw new UnauthorizedException('Sign in required');
    }
    await this.prisma.riderDevice.update({ where: { id: device.id }, data: { lastSeenAt: this.now() } });
  }

  private signPending(riderId: string, deviceId: string): Promise<string> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({ deviceId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(riderId)
      .setAudience(PENDING_AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + PENDING_TTL_SECONDS)
      .sign(this.accessKey);
  }

  private async readPending(token: string): Promise<{ riderId: string; deviceId: string }> {
    const verified = await jwtVerify(token, this.accessKey, { audience: PENDING_AUDIENCE }).catch(() => null);
    const riderId = verified?.payload.sub;
    const deviceId = verified?.payload.deviceId;
    if (typeof riderId !== 'string' || typeof deviceId !== 'string') {
      throw new UnauthorizedException('Sign in required');
    }
    return { riderId, deviceId };
  }

  private async issue(rider: RiderRow): Promise<RiderSessionResult> {
    return {
      status: 'ACTIVE',
      accessToken: await this.signAccess(rider.id),
      expiresIn: ACCESS_TTL_SECONDS,
      refreshToken: await this.issueRefresh(rider.id),
      rider: view(rider),
    };
  }

  private async issueRefresh(riderId: string): Promise<string> {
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

  private signAccess(riderId: string): Promise<string> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(riderId)
      .setAudience('rider')
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
      .sign(this.accessKey);
  }

  private hashRefresh(raw: string): string {
    return createHmac('sha256', this.refreshSecret).update(`rider:${raw}`).digest('hex');
  }

  private async sendDecision(phone: string, ip: string, now: Date) {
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

  private probeCount(key: string, now: number): number {
    const recent = withinWindow(this.probes.get(key) ?? [], now, OTP_SEND_WINDOW_MS);
    this.probes.set(key, recent);
    return recent.length;
  }

  private markProbe(key: string, now: number): void {
    const recent = withinWindow(this.probes.get(key) ?? [], now, OTP_SEND_WINDOW_MS);
    recent.push(now);
    this.probes.set(key, recent);
  }

  private latestProbe(key: string): number | null {
    const times = this.probes.get(key);
    if (!times || times.length === 0) {
      return null;
    }
    return times[times.length - 1] ?? null;
  }
}

function view(rider: RiderRow): RiderView {
  return { id: rider.id, name: rider.name, phone: rider.phone, hasPin: Boolean(rider.pinHash) };
}

function validDevice(value: string): boolean {
  return value.trim().length >= 8 && value.trim().length <= 64;
}

function sendError(reason: 'cooldown' | 'phone' | 'ip'): HttpException {
  if (reason === 'cooldown') {
    return new HttpException('Wait a minute before asking for another code', 429);
  }
  return new HttpException('Too many codes. Try again later.', 429);
}

function verifyError(reason: 'missing' | 'expired' | 'locked' | 'mismatch'): UnauthorizedException {
  if (reason === 'expired') {
    return new UnauthorizedException('This code has expired');
  }
  if (reason === 'locked') {
    return new UnauthorizedException('Too many attempts. Ask for a new code.');
  }
  return new UnauthorizedException('The code is not valid');
}
