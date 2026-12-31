import { HttpException, Inject, Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { t, type Locale } from '@zk/i18n';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { loadEnv } from '../env.js';
import { NOW } from '../auth/now.js';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_MS } from '../auth/policy.js';
import { SMS, WHATSAPP } from '../providers/tokens.js';
import type { SmsProvider, WhatsAppProvider } from '../providers/types.js';
import { sendCode } from './send-code.js';
import { reviewerLogin, reviewerMatches, type ReviewerLogin } from '../handover/reviewer.js';
import {
  OTP_SEND_WINDOW_MS,
  OTP_TTL_MS,
  customerPhone,
  decideSend,
  decideVerify,
  hashOtp,
  otpLocked,
  otpMatches,
  withinWindow,
} from './otp.js';

const customerInclude = { subscriptions: { include: { product: true } } } as const;
type CustomerWithSubs = Prisma.CustomerGetPayload<{ include: typeof customerInclude }>;

export type SubscriptionLine = {
  id: string;
  product: string;
  unit: string;
  qtyPerDay: number;
  slot: string;
  status: string;
};

export type CustomerView = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  subscriptions: SubscriptionLine[];
};

export type CustomerSessionResult = {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  customer: CustomerView;
};

/** A new number that proved it owns the phone. The token is the only way to open an account. */
export type SignUpResult = { signUpToken: string; phone: string };

const SIGN_UP_TTL_SECONDS = 30 * 60;

export const OTP_CODE = Symbol('OTP_CODE');

@Injectable()
export class CustomerAuthService {
  private readonly accessKey: Uint8Array;
  private readonly refreshSecret: string;
  private readonly reviewer: ReviewerLogin | null;
  private readonly probes = new Map<string, number[]>();
  private readonly otpTemplate: string;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(SMS) private readonly sms: SmsProvider,
    @Inject(NOW) private readonly now: () => Date,
    @Inject(OTP_CODE) private readonly code: () => string,
    @Optional() @Inject(WHATSAPP) private readonly whatsapp?: WhatsAppProvider,
  ) {
    const env = loadEnv();
    this.accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    this.refreshSecret = env.JWT_REFRESH_SECRET;
    this.reviewer = reviewerLogin(env.REVIEWER_CUSTOMER_PHONE, env.REVIEWER_CUSTOMER_CODE, 'REVIEWER_CUSTOMER');
    this.otpTemplate = env.WHATSAPP_OTP_TEMPLATE;
  }

  async requestCode(rawPhone: string, ip: string, signUp = false): Promise<{ sent: true }> {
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
    await sendCode({ sms: this.sms, whatsapp: this.whatsapp, template: this.otpTemplate }, { to: phone, code, smsBody: smsBody(locale, code), language: locale });
    return { sent: true };
  }

  async verify(rawPhone: string, code: string): Promise<CustomerSessionResult> {
    const result = await this.verifyOrSignUp(rawPhone, code);
    if ('signUpToken' in result) {
      throw new NotFoundException('This phone is not registered');
    }
    return result;
  }

  async verifyOrSignUp(rawPhone: string, code: string): Promise<CustomerSessionResult | SignUpResult> {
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
  async signUpPhone(token: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(token, this.accessKey, { audience: 'signup' });
      if (typeof payload.sub === 'string') {
        return payload.sub;
      }
    } catch {
      // Fall through to the same answer for an old, edited, or missing token.
    }
    throw new UnauthorizedException('Confirm your phone number again');
  }

  /** Sign in an account that was just opened with a verified phone. */
  async open(customerId: string): Promise<CustomerSessionResult> {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, include: customerInclude });
    if (!customer || customer.status !== 'ACTIVE') {
      throw new NotFoundException('This phone is not registered');
    }
    return this.issue(customer);
  }

  async refresh(raw: string): Promise<CustomerSessionResult> {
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

  customerId(header: string | undefined): Promise<string> {
    return this.requireCustomer(header);
  }

  async profile(header: string | undefined): Promise<CustomerView> {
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

  requestDeletion(header: string | undefined): Promise<{ id: string; status: 'PENDING' }> {
    return this.requestData(header, 'DELETION');
  }

  requestExport(header: string | undefined): Promise<{ id: string; status: 'PENDING' }> {
    return this.requestData(header, 'EXPORT');
  }

  private async requestData(header: string | undefined, kind: 'DELETION' | 'EXPORT'): Promise<{ id: string; status: 'PENDING' }> {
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
    if (otpLocked(latest, now.getTime())) {
      return { ok: false, reason: 'locked' } as const;
    }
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

  private async issue(customer: CustomerWithSubs): Promise<CustomerSessionResult> {
    return {
      accessToken: await this.signAccess(customer.id),
      expiresIn: ACCESS_TTL_SECONDS,
      refreshToken: await this.issueRefresh(customer.id),
      customer: toView(customer),
    };
  }

  private async issueRefresh(customerId: string): Promise<string> {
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

  private signUpToken(phone: string): Promise<string> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(phone)
      .setAudience('signup')
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + SIGN_UP_TTL_SECONDS)
      .sign(this.accessKey);
  }

  private signAccess(customerId: string): Promise<string> {
    const issuedAt = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(customerId)
      .setAudience('customer')
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + ACCESS_TTL_SECONDS)
      .sign(this.accessKey);
  }

  private async requireCustomer(header: string | undefined): Promise<string> {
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
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Sign in required');
    }
  }

  private hashRefresh(raw: string): string {
    return createHmac('sha256', this.refreshSecret).update(`customer:${raw}`).digest('hex');
  }

  private sendError(reason: 'locked' | 'cooldown' | 'phone' | 'ip'): HttpException {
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
}

function smsBody(locale: Locale, code: string): string {
  return `${t(locale, 'sms.otp')} ${code}. ${t(locale, 'sms.otpExpiry')}`;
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

function toView(customer: CustomerWithSubs): CustomerView {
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
