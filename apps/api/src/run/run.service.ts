import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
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
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { countsMatch, isFailReason, locationDue, onTime, variance, type CountLine } from './rules.js';

const PROOF_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const shiftSchema = z.object({
  action: z.enum(['start', 'end']),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
});

const loadSchema = z.object({
  routeId: z.string().min(1),
  lines: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(0).max(500) })).min(1).max(20),
});

const proofSchema = z.object({
  kind: z.enum(['PHOTO', 'SIGNATURE', 'OTP']),
  fileBase64: z.string().trim().max(3_000_000).optional(),
  contentType: z.string().trim().max(100).optional(),
  code: z.string().trim().optional(),
});

const failSchema = z.object({ reason: z.string().trim().min(1).max(40) });

const moneySchema = z.object({
  customerId: z.string().min(1),
  amount: z.number().int().positive().max(100_000_000),
  key: z.string().trim().min(8).max(80).optional(),
});

const pointSchema = z.object({ lat: z.number().finite(), lng: z.number().finite() });

const handoverSchema = z.object({ amount: z.number().int().min(0).max(100_000_000) });

const reportSchema = z.object({
  kind: z.enum(['ISSUE', 'EMERGENCY']),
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
  ) {
    this.refreshSecret = loadEnv().JWT_REFRESH_SECRET;
  }

  async home(header: string | undefined) {
    const riderId = await this.riders.riderId(header);
    const rider = await this.rider(riderId);
    const today = asDay(businessDateIso(new Date()));
    const [shift, deliveries, collection, day] = await Promise.all([
      this.prisma.riderShift.findFirst({ where: { riderId, endedAt: null }, orderBy: { startedAt: 'desc' } }),
      this.prisma.delivery.findMany({
        where: { riderId, date: today },
        include: { rating: true },
      }),
      this.prisma.cashCollection.findUnique({ where: { date_riderId: { date: today, riderId } } }),
      this.prisma.reconciliationDay.findUnique({ where: { date_riderId: { date: today, riderId } } }),
    ]);
    const delivered = deliveries.filter((row) => row.status === 'DELIVERED');
    const stars = delivered.flatMap((row) => (row.rating ? [row.rating.stars] : []));
    return {
      name: rider.name,
      phone: rider.phone,
      shiftOpen: shift !== null,
      delivered: delivered.length,
      failed: deliveries.filter((row) => row.status === 'FAILED').length,
      onTime: delivered.filter((row) => onTime(row.slot, row.updatedAt)).length,
      rating: stars.length === 0 ? null : Math.round(stars.reduce((sum, star) => sum + star, 0) / stars.length),
      collected: collection?.amount ?? 0,
      handed: day?.handedAmount ?? 0,
    };
  }

  async shift(header: string | undefined, body: unknown): Promise<{ id: string; open: boolean }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(shiftSchema, body);
    const open = await this.prisma.riderShift.findFirst({ where: { riderId, endedAt: null }, orderBy: { startedAt: 'desc' } });
    if (input.action === 'start') {
      if (open) {
        return { id: open.id, open: true };
      }
      const row = await this.prisma.riderShift.create({ data: { riderId, startedAt: new Date() } });
      if (input.lat !== undefined && input.lng !== undefined) {
        await this.savePoint(riderId, row.id, input.lat, input.lng, true);
      }
      return { id: row.id, open: true };
    }
    if (!open) {
      throw new BadRequestException('Start the shift first');
    }
    await this.prisma.riderShift.update({ where: { id: open.id }, data: { endedAt: new Date() } });
    return { id: open.id, open: false };
  }

  async route(header: string | undefined): Promise<{
    id: string;
    slot: string;
    loaded: boolean;
    stops: {
      id: string;
      position: number;
      customerId: string;
      name: string;
      productId: string;
      address: string;
      instructions: string;
      product: string;
      unit: string;
      qty: number;
      status: string;
      lat: string;
      lng: string;
    }[];
  }[]> {
    const riderId = await this.riders.riderId(header);
    const today = asDay(businessDateIso(new Date()));
    const routes = await this.prisma.route.findMany({
      where: { riderId, date: today },
      include: {
        loadOut: true,
        stops: {
          orderBy: { position: 'asc' },
          include: {
            delivery: { include: { subscription: { include: { product: true, customer: true, address: true } } } },
          },
        },
      },
      orderBy: { slot: 'asc' },
    });
    return routes.map((row) => ({
      id: row.id,
      slot: row.slot,
      loaded: row.loadOut !== null,
      stops: row.stops.map((stop) => ({
        id: stop.deliveryId,
        position: stop.position,
        customerId: stop.delivery.subscription.customerId,
        name: stop.delivery.subscription.customer.name,
        productId: stop.delivery.subscription.productId,
        address: stop.delivery.subscription.address.text,
        instructions: stop.delivery.subscription.address.instructions ?? '',
        product: stop.delivery.subscription.product.name,
        unit: stop.delivery.subscription.product.unit,
        qty: stop.delivery.qty,
        status: stop.delivery.status,
        lat: stop.delivery.subscription.address.lat.toString(),
        lng: stop.delivery.subscription.address.lng.toString(),
      })),
    }));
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
    if (!countsMatch(expected, input.lines)) {
      throw new BadRequestException('Count does not match the load');
    }
    const saved = await this.prisma.loadOut.create({
      data: { routeId: route.id, riderId, counts: input.lines },
    });
    return { id: saved.id };
  }

  async stop(header: string | undefined, id: string): Promise<{
    id: string;
    customerId: string;
    name: string;
    address: string;
    instructions: string;
    product: string;
    unit: string;
    qty: number;
    status: string;
    slot: string;
    lat: string;
    lng: string;
    proof: string | null;
  }> {
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    const address = delivery.subscription.address;
    return {
      id: delivery.id,
      customerId: delivery.subscription.customerId,
      name: delivery.subscription.customer.name,
      address: address.text,
      instructions: address.instructions ?? '',
      product: delivery.subscription.product.name,
      unit: delivery.subscription.product.unit,
      qty: delivery.qty,
      status: delivery.status,
      slot: delivery.slot,
      lat: address.lat.toString(),
      lng: address.lng.toString(),
      proof: delivery.proof?.type ?? null,
    };
  }

  async sendCode(header: string | undefined, id: string): Promise<{ sent: true }> {
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    if (delivery.status !== 'OUT') {
      throw new ConflictException('This stop is already finished');
    }
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const phone = podPhone(delivery.id);
    const now = new Date();
    await this.prisma.otpChallenge.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
    await this.prisma.otpChallenge.create({
      data: {
        phone,
        codeHash: hashOtp(this.refreshSecret, phone, code),
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
      },
    });
    const locale: Locale = delivery.subscription.customer.language === 'UR' ? 'ur' : 'en';
    await this.sms.send({ to: delivery.subscription.customer.phone, body: `${t(locale, 'sms.otp')} ${code}. ${t(locale, 'sms.otpExpiry')}` });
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
    const fileId = await this.proofFile(delivery.id, input);
    if (input.kind === 'OTP') {
      await this.requireCode(delivery.id, input.code ?? '');
    }
    await this.dispatch.markStop(stop.id, 'DELIVERED', null, delivery.qty);
    await this.prisma.proofOfDelivery.create({
      data: { deliveryId: delivery.id, type: input.kind, fileId, otp: input.kind === 'OTP' ? 'verified' : null },
    });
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
    return { id: delivery.id, status: 'FAILED' };
  }

  async retry(header: string | undefined, id: string): Promise<{ id: string; status: string }> {
    const delivery = await this.ownStop(await this.riders.riderId(header), id);
    if (delivery.status !== 'FAILED') {
      throw new ConflictException('Only a failed stop can be tried again');
    }
    await this.prisma.delivery.update({ where: { id: delivery.id }, data: { status: 'OUT', failureReason: null } });
    if (delivery.proof) {
      await this.prisma.proofOfDelivery.delete({ where: { deliveryId: delivery.id } });
    }
    return { id: delivery.id, status: 'OUT' };
  }

  async collect(header: string | undefined, body: unknown): Promise<{ ids: string[] }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(moneySchema, body);
    await this.ownCustomer(riderId, input.customerId);
    const recorded = await this.payments.record({
      customerId: input.customerId,
      method: 'CASH',
      amount: input.amount,
      riderId,
      date: businessDateIso(new Date()),
    });
    return { ids: recorded.ids };
  }

  async topUp(header: string | undefined, body: unknown): Promise<{ id: string; repeated: boolean }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(moneySchema, body);
    const customer = await this.ownCustomer(riderId, input.customerId);
    const key = `rider-cash:${riderId}:${input.key ?? randomBytes(8).toString('hex')}`;
    const prior = await this.prisma.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
    if (prior) {
      return { id: prior.id, repeated: true };
    }
    const credited = await this.wallets.credit({ customerId: customer.id, amount: input.amount, idempotencyKey: key });
    const today = asDay(businessDateIso(new Date()));
    await this.prisma.cashCollection.upsert({
      where: { date_riderId: { date: today, riderId } },
      create: { riderId, date: today, amount: input.amount },
      update: { amount: { increment: input.amount } },
    });
    await this.receipt(customer, input.amount);
    return { id: credited.id, repeated: false };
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
    return this.savePoint(riderId, shift.id, input.lat, input.lng, false);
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
    const expected = day?.expectedAmount ?? collection?.amount ?? 0;
    const collected = collection?.amount ?? day?.collectedAmount ?? 0;
    const next = variance(input.amount, expected);
    if (day) {
      await this.prisma.reconciliationDay.update({
        where: { id: day.id },
        data: { handedAmount: input.amount, variance: next, collectedAmount: collected },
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
        },
      });
    }
    return { handed: input.amount, variance: next };
  }

  async report(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const riderId = await this.riders.riderId(header);
    const input = parseBody(reportSchema, body);
    const row = await this.prisma.riderReport.create({ data: { riderId, kind: input.kind, body: input.body } });
    return { id: row.id };
  }

  private async savePoint(riderId: string, shiftId: string, lat: number, lng: number, force: boolean): Promise<{ saved: boolean }> {
    const last = await this.prisma.riderLocation.findFirst({ where: { riderId }, orderBy: { recordedAt: 'desc' } });
    if (!force && !locationDue(last?.recordedAt ?? null, new Date())) {
      return { saved: false };
    }
    await this.prisma.riderLocation.create({
      data: { riderId, shiftId, lat: lat.toFixed(6), lng: lng.toFixed(6) },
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

  private async requireCode(deliveryId: string, code: string): Promise<void> {
    const phone = podPhone(deliveryId);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.expiresAt.getTime() <= Date.now() || !otpMatches(this.refreshSecret, phone, code, challenge.codeHash)) {
      throw new UnauthorizedException('The code is not valid');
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
    return rows.map((row) => ({ productId: row.subscription.productId, qty: row.qty }));
  }

  private async rider(id: string) {
    const rider = await this.prisma.rider.findUnique({ where: { id } });
    if (!rider || !rider.active) {
      throw new UnauthorizedException('Sign in required');
    }
    return rider;
  }

  private async receipt(customer: { id: string; phone: string; language: string }, amount: number): Promise<void> {
    const locale: Locale = customer.language === 'UR' ? 'ur' : 'en';
    const body = `${t(locale, 'rider.receipt')}\n${formatPaisa(amount, locale)}`;
    try {
      await this.whatsapp.send({ kind: 'text', to: customer.phone, body });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'failed';
      console.error(`Cash receipt: ${message}`);
    }
    const tokens = await this.prisma.deviceToken.findMany({ where: { customerId: customer.id } });
    for (const token of tokens) {
      await this.push.send({ token: token.token, title: t(locale, 'rider.receipt'), body: formatPaisa(amount, locale) });
    }
  }
}

function podPhone(deliveryId: string): string {
  return `pod:${deliveryId}`;
}
