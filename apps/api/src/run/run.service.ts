import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { t, type Locale } from '@zk/i18n';
import { businessDateIso, formatPaisa } from '@zk/shared';
import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { PaymentsService } from '../billing/payments.service.js';
import { hashOtp, otpMatches } from '../customer-auth/otp.js';
import { DispatchService } from '../dispatch/dispatch.service.js';
import { loadEnv } from '../env.js';
import { asDay } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { MASK, PUSH, SMS, STORAGE } from '../providers/tokens.js';
import type { MaskProvider, PushProvider, SmsProvider, StorageProvider } from '../providers/types.js';
import { RiderAuthService } from '../rider-auth/rider-auth.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WhatsAppUpdates } from '../whatsapp/updates.service.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { addonLines } from './addons.js';
import {
  CASH_REASONS,
  REPORT_CATEGORIES,
  STOP_CODE_ATTEMPTS,
  STOP_CODE_SENDS,
  actionTime,
  countsMatch,
  isFailReason,
  loadShortage,
  locationDue,
  receiptNumber,
  variance,
  type CountLine,
} from './rules.js';

/** Staff who can take the rider's cash at the end of a shift. */
export const CASH_RECEIVERS = ['SUPER_ADMIN', 'OPS_MANAGER', 'DISPATCHER'] as const;

const STOP_CODE_TTL_MS = 10 * 60 * 1000;
const STOP_CODE_GAP_MS = 30 * 1000;
const PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** When the rider did it. A saved action can arrive hours later. */
const at = z.string().datetime().optional();

const shiftSchema = z.object({
  action: z.enum(['start', 'end']),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
  at,
});

const loadSchema = z.object({
  routeId: z.string().min(1),
  lines: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(0).max(500) })).min(1).max(50),
  /** Set when the rider leaves with less than the route needs. */
  shortage: z.boolean().optional(),
});

const proofSchema = z.object({
  kind: z.enum(['PHOTO', 'SIGNATURE', 'OTP']),
  fileBase64: z.string().trim().max(3_000_000).optional(),
  contentType: z.string().trim().max(100).optional(),
  code: z.string().trim().optional(),
  qty: z.number().int().positive().max(500).optional(),
  at,
});

const failSchema = z.object({ reason: z.string().trim().min(1).max(40), note: z.string().trim().max(300).optional() });

const laterSchema = z.object({ note: z.string().trim().max(300).optional() });

const moneySchema = z.object({
  customerId: z.string().min(1),
  amount: z.number().int().positive().max(100_000_000),
  key: z.string().trim().min(8).max(80).optional(),
});

const pointSchema = z.object({ lat: z.number().finite(), lng: z.number().finite(), at });

const handoverSchema = z.object({
  amount: z.number().int().min(0).max(100_000_000),
  receivedById: z.string().min(1).optional(),
  reason: z.enum(CASH_REASONS).optional(),
  note: z.string().trim().max(300).optional(),
});

const reportSchema = z.object({
  kind: z.enum(['ISSUE', 'EMERGENCY']),
  category: z.enum(REPORT_CATEGORIES).optional(),
  body: z.string().trim().min(1).max(500),
});

type StopRow = Prisma.DeliveryGetPayload<{
  include: {
    proof: true;
    stop: true;
    subscription: { include: { product: true; customer: true; address: true } };
    route: { include: { loadOut: true } };
  };
}>;

export type CashResult = {
  id: string;
  receipt: string;
  at: string;
  balance: number | null;
  sent: ('WHATSAPP' | 'PUSH')[];
  repeated: boolean;
};

@Injectable()
export class RunService {
  private readonly refreshSecret: string;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(RiderAuthService) private readonly riders: RiderAuthService,
    @Inject(DispatchService) private readonly dispatch: DispatchService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(WalletService) private readonly wallets: WalletService,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(SMS) private readonly sms: SmsProvider,
    @Inject(PUSH) private readonly push: PushProvider,
    @Inject(MASK) private readonly mask: MaskProvider,
    @Inject(WhatsAppOutbound) private readonly whatsapp: WhatsAppOutbound,
    @Optional() @Inject(WhatsAppUpdates) private readonly updates?: WhatsAppUpdates,
  ) {
    this.refreshSecret = loadEnv().JWT_REFRESH_SECRET;
  }

  async shift(header: string | undefined, body: unknown): Promise<{ id: string; open: boolean }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(shiftSchema, body);
    const open = await this.prisma.riderShift.findFirst({ where: { riderId, endedAt: null }, orderBy: { startedAt: 'desc' } });
    if (input.action === 'start') {
      if (open) {
        return { id: open.id, open: true };
      }
      const row = await this.prisma.riderShift.create({ data: { riderId, startedAt: actionTime(input.at, new Date()) } });
      if (input.lat !== undefined && input.lng !== undefined) {
        await this.savePoint(riderId, row.id, input.lat, input.lng, true);
      }
      return { id: row.id, open: true };
    }
    if (!open) {
      throw new BadRequestException('Start the shift first');
    }
    await this.prisma.riderShift.update({ where: { id: open.id }, data: { endedAt: actionTime(input.at, new Date()) } });
    return { id: open.id, open: false };
  }

  async confirmLoad(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(loadSchema, body);
    const route = await this.prisma.route.findFirst({
      where: { id: input.routeId, riderId },
      include: { loadOut: true, deliveries: true },
    });
    if (!route) {
      throw new NotFoundException('Not found');
    }
    if (route.loadOut) {
      return { id: route.loadOut.id };
    }
    const expected = await this.expectedCounts(route.id);
    const short = countsMatch(expected, input.lines) ? [] : input.shortage === true ? loadShortage(expected, input.lines) : null;
    if (!short) {
      throw new BadRequestException('Count does not match the load');
    }
    const saved = await this.prisma.loadOut.create({
      data: { routeId: route.id, riderId, counts: input.lines },
    });
    if (short.length > 0) {
      await this.reportShortage(riderId, route.slot, short);
    }
    // The rider should not wait while each customer is told.
    void this.tellLeaving(route.deliveries.filter((delivery) => delivery.status === 'OUT').map((delivery) => delivery.id));
    return { id: saved.id };
  }

  private async tellLeaving(deliveryIds: readonly string[]): Promise<void> {
    for (const id of deliveryIds) {
      await this.updates?.onTheWay(id);
    }
  }

  async sendCode(header: string | undefined, id: string): Promise<{ sent: true }> {
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    if (delivery.status !== 'OUT') {
      throw new ConflictException('This stop is already finished');
    }
    const phone = podPhone(delivery.id);
    const now = new Date();
    const sends = await this.prisma.otpChallenge.findMany({ where: { phone }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    if (sends.length >= STOP_CODE_SENDS) {
      throw new HttpException('Too many codes for this stop. Use a photo or a signature.', 429);
    }
    if (sends[0] && now.getTime() - sends[0].createdAt.getTime() < STOP_CODE_GAP_MS) {
      throw new HttpException('Wait a moment before sending another code', 429);
    }
    const code = String(randomInt(10_000)).padStart(4, '0');
    await this.prisma.otpChallenge.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
    await this.prisma.otpChallenge.create({
      data: {
        phone,
        codeHash: hashOtp(this.refreshSecret, phone, code),
        expiresAt: new Date(now.getTime() + STOP_CODE_TTL_MS),
      },
    });
    const locale: Locale = delivery.subscription.customer.language === 'UR' ? 'ur' : 'en';
    await this.sms.send({ to: delivery.subscription.customer.phone, body: `${t(locale, 'rider.codeSms')} ${code}` });
    return { sent: true };
  }

  async deliver(header: string | undefined, id: string, body: unknown): Promise<{ id: string; status: string }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(proofSchema, body);
    const delivery = await this.ownStop(riderId, id);
    this.requireReady(delivery);
    const stop = delivery.stop;
    if (!stop) {
      throw new BadRequestException('This stop is not on a route');
    }
    const qty = input.qty ?? delivery.qty;
    if (qty > delivery.qty) {
      throw new BadRequestException('Delivered quantity is too high');
    }
    const when = actionTime(input.at, new Date());
    const fileId = await this.proofFile(delivery.id, input);
    if (input.kind === 'OTP') {
      await this.requireCode(delivery.id, input.code ?? '', when);
    }
    await this.dispatch.markStop(stop.id, 'DELIVERED', null, qty, false);
    await this.prisma.proofOfDelivery.create({
      data: { deliveryId: delivery.id, type: input.kind, fileId, otp: input.kind === 'OTP' ? 'verified' : null, createdAt: when },
    });
    await this.fulfilAddons(delivery);
    await this.dispatch.tell(delivery.subscription.customerId, delivery.id, 'DELIVERED');
    return { id: delivery.id, status: 'DELIVERED' };
  }

  async fail(header: string | undefined, id: string, body: unknown): Promise<{ id: string; status: string }> {
    const input = parseBody(failSchema, body);
    if (!isFailReason(input.reason)) {
      throw new BadRequestException('Choose a reason');
    }
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    this.requireReady(delivery);
    const stop = delivery.stop;
    if (!stop) {
      throw new BadRequestException('This stop is not on a route');
    }
    await this.dispatch.markStop(stop.id, 'FAILED', input.reason, null);
    await this.prisma.delivery.update({ where: { id: delivery.id }, data: { failureNote: input.note || null } });
    return { id: delivery.id, status: 'FAILED' };
  }

  /** Leave the stop open and move it to the end of the route. */
  async later(header: string | undefined, id: string, body: unknown): Promise<{ id: string; status: string }> {
    const input = parseBody(laterSchema, body);
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    this.requireReady(delivery);
    const stop = delivery.stop;
    if (!stop) {
      throw new BadRequestException('This stop is not on a route');
    }
    const last = await this.prisma.routeStop.findFirst({ where: { routeId: stop.routeId }, orderBy: { position: 'desc' } });
    if (last && last.id !== stop.id) {
      await this.prisma.routeStop.update({ where: { id: stop.id }, data: { position: last.position + 1 } });
    }
    if (input.note) {
      await this.prisma.delivery.update({ where: { id: delivery.id }, data: { failureNote: input.note } });
    }
    return { id: delivery.id, status: 'OUT' };
  }

  async retry(header: string | undefined, id: string): Promise<{ id: string; status: string }> {
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    if (delivery.status !== 'FAILED') {
      throw new ConflictException('Only a failed stop can be tried again');
    }
    await this.prisma.delivery.update({ where: { id: delivery.id }, data: { status: 'OUT', failureReason: null, failureNote: null } });
    if (delivery.proof) {
      await this.prisma.proofOfDelivery.delete({ where: { deliveryId: delivery.id } });
    }
    return { id: delivery.id, status: 'OUT' };
  }

  /** Cash for an invoice. The key stops a repeated send from being counted twice. */
  async collect(header: string | undefined, body: unknown): Promise<CashResult> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(moneySchema, body);
    const customer = await this.ownCustomer(riderId, input.customerId);
    const reference = `run:${riderId}:${input.key ?? randomBytes(8).toString('hex')}`;
    const prior = await this.prisma.payment.findFirst({ where: { customerId: customer.id, method: 'CASH', reference }, orderBy: { number: 'asc' } });
    if (prior) {
      return { id: prior.id, receipt: `RC-${prior.number}`, at: prior.createdAt.toISOString(), balance: null, sent: [], repeated: true };
    }
    const recorded = await this.payments.record({
      customerId: customer.id,
      method: 'CASH',
      amount: input.amount,
      riderId,
      date: businessDateIso(new Date()),
      reference,
    });
    const id = recorded.ids[0] ?? '';
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    const receipt = payment ? `RC-${payment.number}` : receiptNumber(id);
    const sent = await this.receipt(customer, input.amount, receipt, 'INVOICE');
    return { id, receipt, at: (payment?.createdAt ?? new Date()).toISOString(), balance: null, sent, repeated: false };
  }

  async topUp(header: string | undefined, body: unknown): Promise<CashResult> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(moneySchema, body);
    const customer = await this.ownCustomer(riderId, input.customerId);
    const key = `rider-cash:${riderId}:${input.key ?? randomBytes(8).toString('hex')}`;
    const prior = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey: key }, include: { wallet: { select: { balance: true } } } });
    if (prior) {
      return {
        id: prior.id,
        receipt: receiptNumber(prior.id),
        at: prior.createdAt.toISOString(),
        balance: prior.wallet.balance,
        sent: [],
        repeated: true,
      };
    }
    const credited = await this.wallets.credit({ customerId: customer.id, amount: input.amount, idempotencyKey: key });
    const today = asDay(businessDateIso(new Date()));
    await this.prisma.cashCollection.upsert({
      where: { date_riderId: { date: today, riderId } },
      create: { riderId, date: today, amount: input.amount },
      update: { amount: { increment: input.amount } },
    });
    const receipt = receiptNumber(credited.id);
    const sent = await this.receipt(customer, input.amount, receipt, 'WALLET');
    return { id: credited.id, receipt, at: new Date().toISOString(), balance: credited.balance, sent, repeated: false };
  }

  async call(header: string | undefined, id: string): Promise<{ number: string }> {
    const rider = await this.rider(await this.riders.riderId(header));
    const delivery = await this.ownStop(rider.id, id);
    const customerPhone = delivery.subscription.customer.phone;
    const masked = await this.mask.mask({ from: rider.phone, to: customerPhone });
    if (masked.number === customerPhone || masked.number === rider.phone) {
      throw new BadRequestException('That number is not masked');
    }
    return { number: masked.number };
  }

  async point(header: string | undefined, body: unknown): Promise<{ saved: boolean }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(pointSchema, body);
    const shift = await this.prisma.riderShift.findFirst({ where: { riderId, endedAt: null } });
    if (!shift) {
      throw new BadRequestException('Start the shift first');
    }
    return this.savePoint(riderId, shift.id, input.lat, input.lng, false, actionTime(input.at, new Date()));
  }

  async handover(header: string | undefined, body: unknown): Promise<{ handed: number; variance: number }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(handoverSchema, body);
    const today = asDay(businessDateIso(new Date()));
    const [day, collection] = await Promise.all([
      this.prisma.reconciliationDay.findUnique({ where: { date_riderId: { date: today, riderId } } }),
      this.prisma.cashCollection.findUnique({ where: { date_riderId: { date: today, riderId } } }),
    ]);
    if (day?.closedAt) {
      throw new BadRequestException('This day is closed');
    }
    const collected = collection?.amount ?? day?.collectedAmount ?? 0;
    const expected = collection ? collected : (day?.expectedAmount ?? 0);
    const next = variance(input.amount, expected);
    if (next !== 0 && !input.reason) {
      throw new BadRequestException('Say why the cash does not match');
    }
    if (input.receivedById && !(await this.canReceive(input.receivedById))) {
      throw new BadRequestException('Choose who received the cash');
    }
    const details = { receivedById: input.receivedById ?? null, reason: next === 0 ? null : (input.reason ?? null), note: input.note || null };
    if (day) {
      await this.prisma.reconciliationDay.update({
        where: { id: day.id },
        data: { handedAmount: input.amount, variance: next, expectedAmount: expected, collectedAmount: collected, ...details },
      });
    } else {
      await this.prisma.reconciliationDay.create({
        data: {
          date: today,
          riderId,
          expectedAmount: expected,
          collectedAmount: collected,
          handedAmount: input.amount,
          variance: next,
          ...details,
        },
      });
    }
    return { handed: input.amount, variance: next };
  }

  /** An emergency also returns the dispatch number to dial, when one is set. */
  async report(header: string | undefined, body: unknown): Promise<{ id: string; phone: string | null }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(reportSchema, body);
    const row = await this.prisma.riderReport.create({ data: { riderId, kind: input.kind, category: input.category ?? null, body: input.body } });
    const phone = input.kind === 'EMERGENCY' ? await this.dispatchPhone() : null;
    return { id: row.id, phone };
  }

  private async dispatchPhone(): Promise<string | null> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'dispatch.phone' } });
    return typeof row?.value === 'string' && /^\+?\d{7,15}$/.test(row.value) ? row.value : null;
  }

  private async canReceive(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, active: true, roles: { some: { role: { code: { in: [...CASH_RECEIVERS] } } } } },
      select: { id: true },
    });
    return user !== null;
  }

  private async reportShortage(riderId: string, slot: string, short: readonly CountLine[]): Promise<void> {
    const products = await this.prisma.product.findMany({ where: { id: { in: short.map((line) => line.productId) } } });
    const parts = short.map((line) => {
      const product = products.find((row) => row.id === line.productId);
      return `${line.qty} × ${product ? `${product.name} ${product.unit}` : line.productId}`;
    });
    await this.prisma.riderReport.create({
      data: { riderId, kind: 'ISSUE', category: 'SHORT_STOCK', body: `${slot}: ${parts.join(', ')}`.slice(0, 500) },
    });
  }

  /** Add-ons were paid for when they were ordered. They travel with one stop and are finished with it. */
  private async fulfilAddons(delivery: StopRow): Promise<void> {
    if (!delivery.routeId) {
      return;
    }
    const lines = await addonLines(this.prisma, [delivery.routeId]);
    const orders = [...new Set(lines.filter((line) => line.deliveryId === delivery.id).map((line) => line.orderId))];
    if (orders.length > 0) {
      await this.prisma.order.updateMany({ where: { id: { in: orders }, status: 'CONFIRMED' }, data: { status: 'FULFILLED' } });
    }
  }

  private async savePoint(riderId: string, shiftId: string, lat: number, lng: number, force: boolean, when = new Date()): Promise<{ saved: boolean }> {
    const last = await this.prisma.riderLocation.findFirst({ where: { riderId }, orderBy: { recordedAt: 'desc' } });
    if (!force && !locationDue(last?.recordedAt ?? null, when)) {
      return { saved: false };
    }
    await this.prisma.riderLocation.create({
      data: { riderId, shiftId, lat: lat.toFixed(6), lng: lng.toFixed(6), recordedAt: when },
    });
    return { saved: true };
  }

  private requireReady(delivery: StopRow): void {
    if (delivery.status !== 'OUT') {
      throw new ConflictException('This stop is already finished');
    }
    if (!delivery.routeId || !delivery.route?.loadOut) {
      throw new BadRequestException('Confirm the load before you leave');
    }
    if (!delivery.stop) {
      throw new BadRequestException('This stop is not on a route');
    }
  }

  private async proofFile(
    deliveryId: string,
    input: { kind: 'PHOTO' | 'SIGNATURE' | 'OTP'; fileBase64?: string; contentType?: string },
  ): Promise<string | null> {
    if (input.kind === 'OTP') {
      return null;
    }
    if (!input.fileBase64 || !input.contentType || !PROOF_TYPES.has(input.contentType)) {
      throw new BadRequestException('Add a JPEG, PNG, or WebP photo');
    }
    const bytes = Buffer.from(input.fileBase64, 'base64');
    if (bytes.length === 0 || bytes.length > 2_000_000) {
      throw new BadRequestException('Proof image is empty or too large');
    }
    const stored = await this.storage.put({
      key: `pod/${deliveryId}/${input.kind.toLowerCase()}`,
      body: bytes,
      contentType: input.contentType,
    });
    return stored.key;
  }

  /** `when` is the time on the phone, so a code typed without signal still counts after it has expired here. */
  private async requireCode(deliveryId: string, code: string, when: Date): Promise<void> {
    const phone = podPhone(deliveryId);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.expiresAt.getTime() <= when.getTime() || challenge.attempts >= STOP_CODE_ATTEMPTS) {
      throw new BadRequestException('Send a new code');
    }
    if (!otpMatches(this.refreshSecret, phone, code, challenge.codeHash)) {
      await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException('The code is not valid');
    }
    await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });
  }

  private async ownStop(riderId: string, id: string): Promise<StopRow> {
    const delivery = await this.prisma.delivery.findFirst({
      where: { id, riderId },
      include: {
        proof: true,
        stop: true,
        subscription: { include: { product: true, customer: true, address: true } },
        route: { include: { loadOut: true } },
      },
    });
    if (!delivery) {
      throw new NotFoundException('Not found');
    }
    return delivery;
  }

  private async ownCustomer(riderId: string, customerId: string) {
    const today = asDay(businessDateIso(new Date()));
    const delivery = await this.prisma.delivery.findFirst({
      where: { riderId, date: today, subscription: { customerId } },
      include: { subscription: { include: { customer: true } } },
    });
    if (!delivery) {
      throw new NotFoundException('Not found');
    }
    return delivery.subscription.customer;
  }

  private async expectedCounts(routeId: string): Promise<CountLine[]> {
    const rows = await this.prisma.delivery.findMany({
      where: { routeId },
      include: { subscription: true },
    });
    const addons = await addonLines(this.prisma, [routeId]);
    return [
      ...rows.map((row) => ({ productId: row.subscription.productId, qty: row.qty })),
      ...addons.map((line) => ({ productId: line.productId, qty: line.qty })),
    ];
  }

  private async rider(id: string) {
    const rider = await this.prisma.rider.findUnique({ where: { id } });
    if (!rider || !rider.active) {
      throw new UnauthorizedException('Sign in required');
    }
    return rider;
  }

  /** Returns the channels that took the receipt. Outside the WhatsApp window only an approved template can go. */
  private async receipt(
    customer: { id: string; phone: string; language: string },
    amount: number,
    number: string,
    kind: 'WALLET' | 'INVOICE',
  ): Promise<('WHATSAPP' | 'PUSH')[]> {
    const locale: Locale = customer.language === 'UR' ? 'ur' : 'en';
    const title = t(locale, kind === 'WALLET' ? 'rider.receipt' : 'rider.receiptInvoice');
    const detail = `${formatPaisa(amount, locale)} · ${number}`;
    const sent: ('WHATSAPP' | 'PUSH')[] = [];
    if (await this.whatsappReceipt(customer.phone, locale, title, detail, kind)) {
      sent.push('WHATSAPP');
    }
    if (kind === 'INVOICE') {
      // Recording the payment already sends its own alert.
      return sent;
    }
    const tokens = await this.prisma.deviceToken.findMany({ where: { customerId: customer.id } });
    for (const token of tokens) {
      try {
        await this.push.send({ token: token.token, title, body: detail });
        sent.push('PUSH');
      } catch (error) {
        console.error(`Cash receipt push: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
    return [...new Set(sent)];
  }

  private async whatsappReceipt(phone: string, locale: Locale, title: string, detail: string, kind: 'WALLET' | 'INVOICE'): Promise<boolean> {
    try {
      await this.whatsapp.send({ kind: 'text', to: phone, body: `${title}\n${detail}` });
      return true;
    } catch {
      return this.receiptTemplate(phone, locale, `${title} ${detail}`, kind === 'WALLET' ? 'wallet_alert' : 'payment_alert');
    }
  }

  private async receiptTemplate(phone: string, locale: Locale, body: string, name: string): Promise<boolean> {
    try {
      await this.whatsapp.send({ kind: 'template', to: phone, name, language: locale, variables: [body] });
      return true;
    } catch (error) {
      console.error(`Cash receipt: ${error instanceof Error ? error.message : 'failed'}`);
      return false;
    }
  }
}

function podPhone(deliveryId: string): string {
  return `pod:${deliveryId}`;
}
