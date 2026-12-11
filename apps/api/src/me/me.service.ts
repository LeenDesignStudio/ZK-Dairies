import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { PASSWORDS, type Passwords } from '../auth/passwords.js';
import { customerPhone } from '../customer-auth/otp.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { parseBody } from '../parse.js';
import { MAPS, MASK, STORAGE } from '../providers/tokens.js';
import type { MapsProvider, MaskProvider, StorageProvider } from '../providers/types.js';
import { addIsoDays } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { slaDueAt } from '../support/handoff.js';
import { TopUpService } from '../topups/topup.service.js';
import { zoneForPoint, type ZoneShape } from '../whatsapp/zone.js';
import { NotifyService } from '../notify/notify.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { asDay, dayIso, isoDate, orderAmount, spanDays, statementCsv, validPin, validStars } from './rules.js';

const FAMILY_LIMIT = 5;
const START_WINDOW_DAYS = 60;
const ORDER_WINDOW_DAYS = 14;
const VACATION_DAYS = 30;
const CALENDAR_DAYS = 120;

const pointSchema = z.object({
  lat: z.number().finite(),
  lng: z.number().finite(),
});

const addressSchema = pointSchema.extend({
  label: z.string().trim().min(1).max(40),
  text: z.string().trim().min(5).max(200),
  instructions: z.string().trim().max(200).optional(),
});

const addressPatchSchema = z.object({
  label: z.string().trim().min(1).max(40).optional(),
  instructions: z.string().trim().max(200).optional(),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
});

const subscriptionSchema = z.object({
  addressId: z.string().min(1),
  productId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
  slot: z.enum(['MORNING', 'EVENING']),
  startDate: z.string(),
});

const subscriptionPatchSchema = z.object({
  qty: z.number().int().min(1).max(20),
  slot: z.enum(['MORNING', 'EVENING']),
});

const daySchema = z.object({ date: z.string() });

const vacationSchema = z.object({ from: z.string(), to: z.string() });

const orderSchema = z.object({
  addressId: z.string().min(1),
  date: z.string(),
  pin: z.string(),
  lines: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(1).max(20) })).min(1).max(10),
});

const ratingSchema = z.object({
  stars: z.number().int(),
  comment: z.string().trim().max(280).optional(),
});

const topUpSchema = z.object({
  gateway: z.enum(['jazzcash', 'easypaisa', 'card']),
  amount: z.number().int().positive().max(100_000_000),
  pin: z.string(),
  code: z.string().trim().min(3).max(20).optional(),
});

const bankSchema = z.object({
  amount: z.number().int().positive().max(100_000_000),
  pin: z.string(),
  proofBase64: z.string().trim().min(1).max(3_000_000),
  contentType: z.string().trim().min(1).max(100),
  code: z.string().trim().min(3).max(20).optional(),
});

const autoSchema = z.object({
  autoTopUp: z.boolean(),
  autoTopUpAmount: z.number().int().positive().max(100_000_000).nullable().optional(),
});

const pinSchema = z.object({
  pin: z.string(),
  current: z.string().optional(),
});

const languageSchema = z.object({ language: z.enum(['EN', 'UR']) });

const notifySchema = z.object({
  push: z.boolean(),
  sms: z.boolean(),
  whatsapp: z.boolean(),
});

const familySchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(8).max(20),
});

const ticketSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

const onboardSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(20),
  address: z.string().trim().min(5).max(200),
  lat: z.number().finite(),
  lng: z.number().finite(),
  productId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
  slot: z.enum(['MORNING', 'EVENING']),
  startDate: z.string(),
});

type SlotName = 'MORNING' | 'EVENING';

@Injectable()
export class MeService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(CustomerAuthService) private readonly customers: CustomerAuthService,
    @Inject(PASSWORDS) private readonly passwords: Passwords,
    @Inject(WalletService) private readonly wallets: WalletService,
    @Inject(TopUpService) private readonly topups: TopUpService,
    @Inject(ScheduleService) private readonly schedules: ScheduleService,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Optional() @Inject(NotifyService) private readonly notify?: NotifyService,
    @Optional() @Inject(MAPS) private readonly maps?: MapsProvider,
    @Optional() @Inject(MASK) private readonly mask?: MaskProvider,
  ) {}

  async home(header: string | undefined): Promise<{
    name: string;
    phone: string;
    language: 'EN' | 'UR';
    balance: number;
    autoTopUp: boolean;
    autoTopUpAmount: number | null;
    pinSet: boolean;
    notify: { push: boolean; sms: boolean; whatsapp: boolean };
    today: { id: string; product: string; unit: string; slot: string; qty: number; status: string }[];
  }> {
    const customerId = await this.customers.customerId(header);
    const today = businessDateIso(new Date());
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: { wallet: true, notifyPref: true },
    });
    if (!customer) {
      throw new NotFoundException('Sign in required');
    }
    const deliveries = await this.prisma.delivery.findMany({
      where: { date: asDay(today), subscription: { customerId } },
      include: { subscription: { include: { product: true } } },
      orderBy: { slot: 'asc' },
    });
    return {
      name: customer.name,
      phone: customer.phone,
      language: customer.language,
      balance: customer.wallet?.balance ?? 0,
      autoTopUp: customer.wallet?.autoTopUp ?? false,
      autoTopUpAmount: customer.wallet?.autoTopUpAmount ?? null,
      pinSet: customer.pinHash !== null,
      notify: {
        push: customer.notifyPref?.push ?? true,
        sms: customer.notifyPref?.sms ?? true,
        whatsapp: customer.notifyPref?.whatsapp ?? true,
      },
      today: deliveries.map((delivery) => ({
        id: delivery.id,
        product: delivery.subscription.product.name,
        unit: delivery.subscription.product.unit,
        slot: delivery.slot,
        qty: delivery.qty,
        status: delivery.status,
      })),
    };
  }

  products(): Promise<{ id: string; name: string; unit: string; price: number }[]> {
    return this.prisma.product.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, unit: true, price: true },
    });
  }

  async check(body: unknown): Promise<{ id: string; name: string; slots: string[] }> {
    const point = parseBody(pointSchema, body);
    const zone = await this.zoneAt(point.lat, point.lng);
    return { id: zone.id, name: zone.name, slots: [...zone.slots] };
  }

  async addresses(header: string | undefined): Promise<
    { id: string; label: string; text: string; lat: string; lng: string; instructions: string; zone: string }[]
  > {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.address.findMany({
      where: { customerId },
      include: { zone: true },
      orderBy: { label: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      text: row.text,
      lat: row.lat.toString(),
      lng: row.lng.toString(),
      instructions: row.instructions ?? '',
      zone: row.zone.name,
    }));
  }

  async addAddress(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(addressSchema, body);
    const zone = await this.zoneAt(input.lat, input.lng);
    const row = await this.prisma.address.create({
      data: {
        customerId,
        label: input.label,
        text: input.text,
        lat: coordinate(input.lat, 90),
        lng: coordinate(input.lng, 180),
        zoneId: zone.id,
        instructions: input.instructions ?? null,
      },
    });
    return { id: row.id };
  }

  async patchAddress(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(addressPatchSchema, body);
    const address = await this.ownAddress(customerId, id);
    let zoneId = address.zoneId;
    if (input.lat !== undefined || input.lng !== undefined) {
      const lat = input.lat ?? Number(address.lat.toString());
      const lng = input.lng ?? Number(address.lng.toString());
      zoneId = (await this.zoneAt(lat, lng)).id;
    }
    await this.prisma.address.update({
      where: { id },
      data: {
        label: input.label,
        instructions: input.instructions,
        zoneId,
        ...(input.lat !== undefined ? { lat: coordinate(input.lat, 90) } : {}),
        ...(input.lng !== undefined ? { lng: coordinate(input.lng, 180) } : {}),
      },
    });
    return { id };
  }

  async subscriptions(header: string | undefined): Promise<
    { id: string; product: string; unit: string; qty: number; slot: string; status: string; startDate: string; address: string }[]
  > {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.subscription.findMany({
      where: { customerId },
      include: { product: true, address: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      product: row.product.name,
      unit: row.product.unit,
      qty: row.qtyPerDay,
      slot: row.slot,
      status: row.status,
      startDate: dayIso(row.startDate),
      address: row.address.label,
    }));
  }

  async addSubscription(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(subscriptionSchema, body);
    const start = this.futureDay(input.startDate, START_WINDOW_DAYS);
    const address = await this.ownAddress(customerId, input.addressId);
    const zone = await this.zoneById(address.zoneId);
    this.requireSlot(zone, input.slot);
    const product = await this.product(input.productId);
    const row = await this.prisma.subscription.create({
      data: {
        customerId,
        addressId: address.id,
        productId: product.id,
        qtyPerDay: input.qty,
        slot: input.slot,
        startDate: asDay(start),
        status: 'ACTIVE',
      },
    });
    await this.prisma.subscriptionChange.create({
      data: { subscriptionId: row.id, qtyPerDay: input.qty, slot: input.slot, status: 'ACTIVE', source: 'APP' },
    });
    await this.prisma.delivery.create({
      data: {
        subscriptionId: row.id,
        date: asDay(start),
        slot: input.slot,
        zoneId: address.zoneId,
        qty: input.qty,
        status: 'SCHEDULED',
      },
    });
    await this.refresh();
    return { id: row.id };
  }

  async patchSubscription(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(subscriptionPatchSchema, body);
    const row = await this.ownSubscription(await this.customers.customerId(header), id);
    if (row.status === 'CANCELLED') {
      throw new BadRequestException('This subscription is cancelled');
    }
    const zone = await this.zoneById(row.address.zoneId);
    this.requireSlot(zone, input.slot);
    await this.prisma.subscription.update({
      where: { id },
      data: { qtyPerDay: input.qty, slot: input.slot },
    });
    await this.prisma.subscriptionChange.create({
      data: { subscriptionId: id, qtyPerDay: input.qty, slot: input.slot, status: row.status, source: 'APP' },
    });
    await this.refresh();
    return { id };
  }

  async pause(header: string | undefined, id: string): Promise<{ status: string }> {
    return this.setStatus(header, id, 'PAUSED');
  }

  async resume(header: string | undefined, id: string): Promise<{ status: string }> {
    return this.setStatus(header, id, 'ACTIVE');
  }

  async skip(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const date = this.futureDay(parseBody(daySchema, body).date, START_WINDOW_DAYS);
    const row = await this.ownSubscription(await this.customers.customerId(header), id);
    await this.prisma.pause.create({
      data: { subscriptionId: row.id, fromDate: asDay(date), toDate: asDay(date), reason: 'skip' },
    });
    await this.refresh();
    return { id };
  }

  async vacation(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(vacationSchema, body);
    const from = this.futureDay(input.from, START_WINDOW_DAYS);
    const to = this.futureDay(input.to, START_WINDOW_DAYS);
    const span = spanDays(from, to);
    if (span === null || span < 0 || span > VACATION_DAYS) {
      throw new BadRequestException('Choose a vacation of 30 days or less');
    }
    const row = await this.ownSubscription(await this.customers.customerId(header), id);
    await this.prisma.pause.create({
      data: { subscriptionId: row.id, fromDate: asDay(from), toDate: asDay(to), reason: 'vacation' },
    });
    await this.refresh();
    return { id };
  }

  async deliveries(
    header: string | undefined,
    from: string | undefined,
    to: string | undefined,
  ): Promise<{ id: string; date: string; slot: string; qty: number; status: string; product: string }[]> {
    const customerId = await this.customers.customerId(header);
    const today = businessDateIso(new Date());
    const start = from === undefined ? addIsoDays(today, -30) : this.knownDay(from);
    const end = to === undefined ? addIsoDays(today, 14) : this.knownDay(to);
    const span = spanDays(start, end);
    if (span === null || span < 0 || span > CALENDAR_DAYS) {
      throw new BadRequestException('Choose a shorter range');
    }
    const rows = await this.prisma.delivery.findMany({
      where: { date: { gte: asDay(start), lte: asDay(end) }, subscription: { customerId } },
      include: { subscription: { include: { product: true } } },
      orderBy: [{ date: 'asc' }, { slot: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      date: dayIso(row.date),
      slot: row.slot,
      qty: row.qty,
      status: row.status,
      product: row.subscription.product.name,
    }));
  }

  async delivery(header: string | undefined, id: string): Promise<{
    id: string;
    date: string;
    slot: string;
    qty: number;
    status: string;
    product: string;
    proof: { type: string; url: string | null } | null;
    rating: { stars: number; comment: string } | null;
    rider: { name: string; seenAt: string; lat: string; lng: string; etaSeconds: number | null } | null;
    home: { lat: string; lng: string };
    stopsAway: number | null;
    loadedAt: string | null;
  }> {
    const customerId = await this.customers.customerId(header);
    const row = await this.prisma.delivery.findFirst({
      where: { id, subscription: { customerId } },
      include: {
        proof: true,
        rating: true,
        rider: true,
        subscription: { include: { product: true, address: true } },
        stop: true,
        route: { include: { loadOut: { select: { confirmedAt: true } } } },
      },
    });
    if (!row) {
      throw new NotFoundException('Not found');
    }
    // Stops on the same route before this one that the rider has not finished yet.
    const stopsAway =
      row.status === 'OUT' && row.stop && row.routeId
        ? await this.prisma.routeStop.count({
            where: { routeId: row.routeId, position: { lt: row.stop.position }, delivery: { status: { in: ['OUT', 'SCHEDULED'] } } },
          })
        : null;
    const live = dayIso(row.date) === businessDateIso(new Date()) && (row.status === 'OUT' || row.status === 'DELIVERED');
    const ping =
      live && row.riderId
        ? await this.prisma.riderLocation.findFirst({
            where: { riderId: row.riderId },
            orderBy: { recordedAt: 'desc' },
          })
        : null;
    let url: string | null = null;
    if (row.proof?.fileId) {
      try {
        url = await this.storage.signedUrl(row.proof.fileId);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'failed';
        console.error(`Proof link: ${message}`);
      }
    }
    let etaSeconds: number | null = null;
    if (ping && this.maps) {
      try {
        const estimate = await this.maps.eta({
          origin: { lat: ping.lat.toString(), lng: ping.lng.toString() },
          destination: { lat: row.subscription.address.lat.toString(), lng: row.subscription.address.lng.toString() },
        });
        etaSeconds = estimate?.seconds ?? null;
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'not configured') {
          throw error;
        }
      }
    }
    return {
      id: row.id,
      date: dayIso(row.date),
      slot: row.slot,
      qty: row.qty,
      status: row.status,
      product: row.subscription.product.name,
      proof: row.proof ? { type: row.proof.type, url } : null,
      rating: row.rating ? { stars: row.rating.stars, comment: row.rating.comment ?? '' } : null,
      rider: row.rider && ping ? { name: row.rider.name, seenAt: ping.recordedAt.toISOString(), lat: ping.lat.toString(), lng: ping.lng.toString(), etaSeconds } : null,
      home: { lat: row.subscription.address.lat.toString(), lng: row.subscription.address.lng.toString() },
      stopsAway,
      loadedAt: row.route?.loadOut?.confirmedAt.toISOString() ?? null,
    };
  }

  /** A masked number the customer can dial to reach today's rider. Neither side sees the other's real number. */
  async callRider(header: string | undefined, id: string): Promise<{ number: string }> {
    const customerId = await this.customers.customerId(header);
    const row = await this.prisma.delivery.findFirst({
      where: { id, subscription: { customerId } },
      include: { rider: true, subscription: { include: { customer: true } } },
    });
    if (!row || !row.rider || row.status !== 'OUT' || dayIso(row.date) !== businessDateIso(new Date())) {
      throw new NotFoundException('Not found');
    }
    if (!this.mask) {
      throw new BadRequestException('Calling is not available');
    }
    const own = row.subscription.customer.phone;
    const masked = await this.mask.mask({ from: own, to: row.rider.phone });
    if (masked.number === own || masked.number === row.rider.phone) {
      throw new BadRequestException('That number is not masked');
    }
    return { number: masked.number };
  }

  async mapTile(header: string | undefined, z: number, x: number, y: number): Promise<{ body: Uint8Array; contentType: string }> {
    await this.customers.customerId(header);
    if (!this.maps || !Number.isInteger(z) || z < 0 || z > 19) {
      throw new NotFoundException('Not found');
    }
    const size = 2 ** z;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size || y >= size) {
      throw new NotFoundException('Not found');
    }
    try {
      return await this.maps.tile(z, x, y);
    } catch (error) {
      if (error instanceof Error && error.message === 'not configured') {
        throw new NotFoundException('Not found');
      }
      throw error;
    }
  }

  async rate(header: string | undefined, id: string, body: unknown): Promise<{ stars: number }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(ratingSchema, body);
    if (!validStars(input.stars)) {
      throw new BadRequestException('Choose a rating from 1 to 5');
    }
    const row = await this.prisma.delivery.findFirst({
      where: { id, subscription: { customerId } },
      include: { rating: true },
    });
    if (!row) {
      throw new NotFoundException('Not found');
    }
    if (row.rating) {
      return { stars: row.rating.stars };
    }
    if (row.status !== 'DELIVERED') {
      throw new BadRequestException('You can rate a delivery after it arrives');
    }
    await this.prisma.rating.create({
      data: { deliveryId: row.id, customerId, stars: input.stars, comment: input.comment ? input.comment : null },
    });
    return { stars: input.stars };
  }

  private async tell(customerId: string, event: 'ORDER' | 'DELIVERY' | 'WALLET' | 'PAYMENT' | 'LOW_BALANCE' | 'REMINDER', detail?: string): Promise<void> {
    if (!this.notify) {
      return;
    }
    try {
      await this.notify.sendEvent({ customerId, event, detail });
    } catch (error) {
      console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
    }
  }

  async placeOrder(
    header: string | undefined,
    body: unknown,
  ): Promise<{ id: string; total: number; status: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(orderSchema, body);
    await this.requirePin(customerId, input.pin);
    const date = this.futureDay(input.date, ORDER_WINDOW_DAYS);
    const address = await this.ownAddress(customerId, input.addressId);
    const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    const priced = [];
    for (const line of input.lines) {
      const product = await this.product(line.productId);
      priced.push({ productId: product.id, qty: line.qty, unitPrice: product.price, amount: line.qty * product.price });
    }
    const total = orderAmount(priced.map((line) => ({ qty: line.qty, price: line.unitPrice })));
    if (total === null || total < 1) {
      throw new BadRequestException('That order is empty');
    }
    const order = await this.prisma.order.create({
      data: {
        customerId,
        walletId: wallet.id,
        addressId: address.id,
        date: asDay(date),
        status: 'PENDING',
        total,
        lines: { create: priced },
      },
    });
    try {
      await this.wallets.confirmOrder(order.id);
    } catch (error) {
      await this.prisma.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
      throw error;
    }
    await this.tell(customerId, 'ORDER');
    return { id: order.id, total, status: 'CONFIRMED' };
  }

  async orders(header: string | undefined): Promise<{ id: string; date: string; total: number; status: string }[]> {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.order.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return rows.map((row) => ({ id: row.id, date: dayIso(row.date), total: row.total, status: row.status }));
  }

  async setAutoTopUp(header: string | undefined, body: unknown): Promise<{ autoTopUp: boolean }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(autoSchema, body);
    if (input.autoTopUp && (input.autoTopUpAmount === undefined || input.autoTopUpAmount === null)) {
      throw new BadRequestException('Choose an amount to remind you');
    }
    const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    await this.prisma.wallet.update({
      where: { id: wallet.id },
      data: { autoTopUp: input.autoTopUp, autoTopUpAmount: input.autoTopUp ? input.autoTopUpAmount : wallet.autoTopUpAmount },
    });
    return { autoTopUp: input.autoTopUp };
  }

  async startTopUp(header: string | undefined, body: unknown): Promise<{ id: string; url: string; status: 'PENDING' }> {
    const input = parseBody(topUpSchema, body);
    await this.requirePin(await this.customers.customerId(header), input.pin);
    return this.topups.start(header, { gateway: input.gateway, amount: input.amount, code: input.code });
  }

  async startBank(header: string | undefined, body: unknown): Promise<{ id: string; status: 'PENDING' }> {
    const input = parseBody(bankSchema, body);
    await this.requirePin(await this.customers.customerId(header), input.pin);
    return this.topups.startBank(header, {
      amount: input.amount,
      proofBase64: input.proofBase64,
      contentType: input.contentType,
      code: input.code,
    });
  }

  async statement(header: string | undefined): Promise<string> {
    const customerId = await this.customers.customerId(header);
    const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    const rows = await this.prisma.ledgerEntry.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return statementCsv(rows.map((row) => ({ at: row.createdAt.toISOString(), type: row.type, amount: row.amount })));
  }

  async invoices(header: string | undefined): Promise<
    { id: string; from: string; to: string; total: number; status: string; kind: string }[]
  > {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.invoice.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 26,
    });
    return rows.map((row) => ({
      id: row.id,
      from: dayIso(row.periodStart),
      to: dayIso(row.periodEnd),
      total: row.total,
      status: row.status,
      kind: row.kind,
    }));
  }

  async support(header: string | undefined): Promise<{
    tickets: { id: string; subject: string; status: string }[];
    messages: { id: string; direction: string; body: string; at: string }[];
  }> {
    const customerId = await this.customers.customerId(header);
    const tickets = await this.prisma.ticket.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const conversation = await this.prisma.conversation.findFirst({
      where: { customerId },
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 100 } },
    });
    return {
      tickets: tickets.map((ticket) => ({ id: ticket.id, subject: ticket.subject, status: ticket.status })),
      messages: (conversation?.messages ?? []).map((message) => ({
        id: message.id,
        direction: message.direction,
        body: message.body,
        at: message.createdAt.toISOString(),
      })),
    };
  }

  async sendSupport(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const text = parseBody(ticketSchema, body).body;
    const open = await this.prisma.ticket.findFirst({
      where: { customerId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      orderBy: { createdAt: 'desc' },
    });
    const ticket =
      open ??
      (await this.prisma.ticket.create({
        data: {
          customerId,
          subject: text.slice(0, 80),
          status: 'OPEN',
          category: 'OTHER',
          priority: 'NORMAL',
          slaDueAt: slaDueAt(await this.slaHours(), new Date()),
        },
      }));
    await this.prisma.ticketMessage.create({ data: { ticketId: ticket.id, body: text, internal: false } });
    const conversation = await this.conversation(customerId);
    const message = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        direction: 'INBOUND',
        body: text,
        providerMessageId: `app-${randomBytes(8).toString('hex')}`,
        status: 'DELIVERED',
      },
    });
    return { id: message.id };
  }

  async family(header: string | undefined): Promise<{ id: string; name: string; phone: string }[]> {
    const customerId = await this.customers.customerId(header);
    return this.prisma.familyContact.findMany({
      where: { customerId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, phone: true },
    });
  }

  async addFamily(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(familySchema, body);
    const phone = customerPhone(input.phone);
    if (!phone) {
      throw new BadRequestException('Phone number is not valid');
    }
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (customer?.phone === phone) {
      throw new BadRequestException('That is already your number');
    }
    const count = await this.prisma.familyContact.count({ where: { customerId } });
    if (count >= FAMILY_LIMIT) {
      throw new BadRequestException('You can save 5 family contacts');
    }
    try {
      const row = await this.prisma.familyContact.create({ data: { customerId, name: input.name, phone } });
      return { id: row.id };
    } catch (error) {
      if (isUnique(error)) {
        throw new BadRequestException('That phone is already saved');
      }
      throw error;
    }
  }

  async removeFamily(header: string | undefined, id: string): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const row = await this.prisma.familyContact.findFirst({ where: { id, customerId } });
    if (!row) {
      throw new NotFoundException('Not found');
    }
    await this.prisma.familyContact.delete({ where: { id } });
    return { id };
  }

  async setLanguage(header: string | undefined, body: unknown): Promise<{ language: 'EN' | 'UR' }> {
    const customerId = await this.customers.customerId(header);
    const language = parseBody(languageSchema, body).language;
    await this.prisma.customer.update({ where: { id: customerId }, data: { language } });
    return { language };
  }

  async setPin(header: string | undefined, body: unknown): Promise<{ pinSet: true }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(pinSchema, body);
    if (!validPin(input.pin)) {
      throw new BadRequestException('Use 4 to 6 digits');
    }
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw new NotFoundException('Sign in required');
    }
    if (customer.pinHash) {
      const matches = input.current !== undefined && (await this.passwords.verify(customer.pinHash, input.current));
      if (!matches) {
        throw new BadRequestException('PIN is not correct');
      }
    }
    await this.prisma.customer.update({
      where: { id: customerId },
      data: { pinHash: await this.passwords.hash(input.pin) },
    });
    return { pinSet: true };
  }

  async setNotify(header: string | undefined, body: unknown): Promise<{ push: boolean; sms: boolean; whatsapp: boolean }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(notifySchema, body);
    await this.prisma.notifyPref.upsert({
      where: { customerId },
      create: { customerId, ...input },
      update: input,
    });
    return input;
  }

  async onboard(body: unknown): Promise<{ id: string }> {
    const input = parseBody(onboardSchema, body);
    const phone = customerPhone(input.phone);
    if (!phone) {
      throw new BadRequestException('Phone number is not valid');
    }
    const start = this.futureDay(input.startDate, START_WINDOW_DAYS);
    const zone = await this.zoneAt(input.lat, input.lng);
    this.requireSlot(zone, input.slot);
    const product = await this.product(input.productId);
    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: { name: input.name, phone, language: 'EN', status: 'ACTIVE', billingMode: 'WALLET' },
        });
        await tx.wallet.create({ data: { id: `wal_${customer.id}`, customerId: customer.id, balance: 0 } });
        const address = await tx.address.create({
          data: {
            customerId: customer.id,
            label: 'Home',
            text: input.address,
            lat: coordinate(input.lat, 90),
            lng: coordinate(input.lng, 180),
            zoneId: zone.id,
          },
        });
        const subscription = await tx.subscription.create({
          data: {
            customerId: customer.id,
            addressId: address.id,
            productId: product.id,
            qtyPerDay: input.qty,
            slot: input.slot,
            startDate: asDay(start),
            status: 'ACTIVE',
          },
        });
        await tx.subscriptionChange.create({
          data: {
            subscriptionId: subscription.id,
            qtyPerDay: input.qty,
            slot: input.slot,
            status: 'ACTIVE',
            source: 'APP',
          },
        });
        await tx.delivery.create({
          data: {
            subscriptionId: subscription.id,
            date: asDay(start),
            slot: input.slot,
            zoneId: zone.id,
            qty: input.qty,
            status: 'SCHEDULED',
          },
        });
        return customer.id;
      });
      await this.refresh();
      return { id: saved };
    } catch (error) {
      if (isUnique(error)) {
        throw new BadRequestException('This phone already has an account');
      }
      throw error;
    }
  }

  private async setStatus(
    header: string | undefined,
    id: string,
    status: 'ACTIVE' | 'PAUSED',
  ): Promise<{ status: string }> {
    const row = await this.ownSubscription(await this.customers.customerId(header), id);
    if (row.status === 'CANCELLED') {
      throw new BadRequestException('This subscription is cancelled');
    }
    if (row.status === status) {
      return { status };
    }
    await this.prisma.subscription.update({ where: { id }, data: { status } });
    await this.prisma.subscriptionChange.create({
      data: { subscriptionId: id, qtyPerDay: row.qtyPerDay, slot: row.slot, status, source: 'APP' },
    });
    await this.refresh();
    return { status };
  }

  private async requirePin(customerId: string, pin: string): Promise<void> {
    if (!validPin(pin)) {
      throw new BadRequestException('PIN is not correct');
    }
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { pinHash: true } });
    if (!customer?.pinHash) {
      throw new BadRequestException('Set a PIN before you pay');
    }
    if (!(await this.passwords.verify(customer.pinHash, pin))) {
      throw new BadRequestException('PIN is not correct');
    }
  }

  private futureDay(value: string, window: number): string {
    const day = this.knownDay(value);
    const today = businessDateIso(new Date());
    const span = spanDays(today, day);
    if (span === null || span < 0 || span > window) {
      throw new BadRequestException('Choose a date we can deliver');
    }
    return day;
  }

  private knownDay(value: string): string {
    const day = isoDate(value);
    if (!day) {
      throw new BadRequestException('Choose a date we can deliver');
    }
    return day;
  }

  private async ownAddress(customerId: string, id: string): Promise<{ id: string; zoneId: string; lat: { toString(): string }; lng: { toString(): string } }> {
    const address = await this.prisma.address.findFirst({ where: { id, customerId } });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  private async ownSubscription(customerId: string, id: string): Promise<{
    id: string;
    status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
    qtyPerDay: number;
    slot: SlotName;
    address: { zoneId: string };
  }> {
    const row = await this.prisma.subscription.findFirst({
      where: { id, customerId },
      include: { address: true },
    });
    if (!row || (row.status !== 'ACTIVE' && row.status !== 'PAUSED' && row.status !== 'CANCELLED')) {
      throw new NotFoundException('Subscription not found');
    }
    const slot: SlotName = row.slot === 'EVENING' ? 'EVENING' : 'MORNING';
    return { id: row.id, status: row.status, qtyPerDay: row.qtyPerDay, slot, address: { zoneId: row.address.zoneId } };
  }

  private async product(id: string): Promise<{ id: string; price: number }> {
    const product = await this.prisma.product.findFirst({ where: { id, active: true } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  private async zoneAt(lat: number, lng: number): Promise<ZoneShape> {
    coordinate(lat, 90);
    coordinate(lng, 180);
    const rows = await this.prisma.zone.findMany({ where: { active: true } });
    const zone = zoneForPoint(
      rows.map((row) => ({ id: row.id, name: row.name, active: row.active, slots: row.slots, polygon: row.polygon })),
      lat,
      lng,
    );
    if (!zone) {
      throw new BadRequestException('That location is outside the delivery area');
    }
    return zone;
  }

  private async zoneById(id: string): Promise<ZoneShape> {
    const zone = await this.prisma.zone.findUnique({ where: { id } });
    if (!zone || !zone.active) {
      throw new BadRequestException('That location is outside the delivery area');
    }
    return { id: zone.id, name: zone.name, active: zone.active, slots: zone.slots, polygon: zone.polygon };
  }

  private requireSlot(zone: ZoneShape, slot: SlotName): void {
    if (!zone.slots.includes(slot)) {
      throw new BadRequestException('That slot is not offered there');
    }
  }

  private async conversation(customerId: string): Promise<{ id: string }> {
    const existing = await this.prisma.conversation.findFirst({ where: { customerId } });
    if (existing) {
      await this.prisma.conversation.update({ where: { id: existing.id }, data: { handoffState: 'HUMAN' } });
      return existing;
    }
    return this.prisma.conversation.create({ data: { customerId, handoffState: 'HUMAN' } });
  }

  private async slaHours(): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'ticket.slaHours' } });
    return typeof row?.value === 'number' && Number.isFinite(row.value) ? row.value : 24;
  }

  private async refresh(): Promise<void> {
    try {
      await this.schedules.generate();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'failed';
      console.error(`Schedule refresh: ${message}`);
    }
  }
}

function coordinate(value: number, max: number): string {
  if (!Number.isFinite(value) || Math.abs(value) > max) {
    throw new BadRequestException('That location is outside the delivery area');
  }
  return value.toFixed(6);
}

function isUnique(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
