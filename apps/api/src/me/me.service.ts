import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { PASSWORDS, type Passwords } from '../auth/passwords.js';
import { customerPhone } from '../customer-auth/otp.js';
import { CustomerAuthService, type CustomerSessionResult } from '../customer-auth/customer-auth.service.js';
import { parseBody } from '../parse.js';
import { MAPS, MASK, STORAGE } from '../providers/tokens.js';
import type { MapsProvider, MaskProvider, StorageProvider } from '../providers/types.js';
import { addIsoDays } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { TopUpService } from '../topups/topup.service.js';
import { zoneForPoint, type ZoneShape } from '../whatsapp/zone.js';
import { NotifyService } from '../notify/notify.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PlansService } from './plans.service.js';
import { SignupReferralService } from '../referrals/signup-referral.service.js';
import { asDay, dayIso, isoDate, orderAmount, spanDays, statementCsv, validPin, validStars } from './rules.js';

const FAMILY_LIMIT = 5;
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
  text: z.string().trim().min(5).max(200).optional(),
  isDefault: z.literal(true).optional(),
  instructions: z.string().trim().max(200).optional(),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
});

const subscriptionSchema = z.object({
  addressId: z.string().min(1),
  productId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
  slot: z.enum(['MORNING', 'EVENING']),
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  startDate: z.string(),
});

const subscriptionPatchSchema = z.object({
  qty: z.number().int().min(1).max(20),
  slot: z.enum(['MORNING', 'EVENING']),
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
});

const orderSchema = z.object({
  addressId: z.string().min(1),
  date: z.string(),
  pin: z.string(),
  lines: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(1).max(20) })).min(1).max(10),
});

const ratingSchema = z.object({
  stars: z.number().int(),
  comment: z.string().trim().max(280).optional(),
  tags: z.array(z.enum(['ON_TIME', 'FRESH', 'POLITE', 'LATE', 'LEAKED'])).max(5).default([]),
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
  reference: z.string().trim().max(60).optional(),
});

const pinSchema = z.object({
  pin: z.string(),
  current: z.string().optional(),
});

const familyDetails = { relation: z.string().trim().max(30).optional(), notify: z.boolean().default(false), canReceive: z.boolean().default(true) };

const familySchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(8).max(20),
  ...familyDetails,
});

const familyPatchSchema = z.object({ name: z.string().trim().min(1).max(80), ...familyDetails });

const onboardSchema = addressSchema.extend({
  signUpToken: z.string().min(20),
  name: z.string().trim().min(2).max(80),
  email: z.union([z.literal(''), z.string().trim().email().max(120)]).optional(),
  language: z.enum(['EN', 'UR']).default('EN'),
  /** A friend's code. The friend's discount comes off this customer's first order. */
  referralCode: z.string().trim().max(20).optional(),
});

type SlotName = 'MORNING' | 'EVENING';

type HomeStop = { id: string; subscriptionId: string; product: string; unit: string; slot: string; qty: number; status: string; address: string };

function weekdays(days: readonly number[] | undefined): number[] {
  return days ? [...new Set(days)].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7];
}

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
    @Inject(PlansService) private readonly plans: PlansService,
    @Optional() @Inject(NotifyService) private readonly notify?: NotifyService,
    @Optional() @Inject(MAPS) private readonly maps?: MapsProvider,
    @Optional() @Inject(MASK) private readonly mask?: MaskProvider,
    @Optional() @Inject(SignupReferralService) private readonly referrals?: SignupReferralService,
  ) {}

  async home(header: string | undefined): Promise<{
    name: string;
    phone: string;
    language: 'EN' | 'UR';
    balance: number;
    autoTopUp: boolean;
    autoTopUpAmount: number | null;
    pinSet: boolean;
    unread: number;
    cutoff: { time: string; from: string };
    today: HomeStop[];
    tomorrow: HomeStop[];
  }> {
    const customerId = await this.customers.customerId(header);
    const today = businessDateIso(new Date());
    const tomorrow = addIsoDays(today, 1);
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, include: { wallet: true } });
    if (!customer) {
      throw new NotFoundException('Sign in required');
    }
    const [rows, unread, cutoff] = await Promise.all([
      this.prisma.delivery.findMany({
        where: { date: { in: [asDay(today), asDay(tomorrow)] }, subscription: { customerId, status: { not: 'CANCELLED' } } },
        include: { subscription: { include: { product: true, address: true } } },
        orderBy: { slot: 'desc' },
      }),
      this.prisma.notification.count({ where: { customerId, readAt: null } }),
      this.plans.cutoff(),
    ]);
    const on = (date: string) =>
      rows
        .filter((row) => dayIso(row.date) === date)
        .map((row) => ({
          id: row.id,
          subscriptionId: row.subscriptionId,
          product: row.subscription.product.name,
          unit: row.subscription.product.unit,
          slot: row.slot,
          qty: row.qty,
          status: row.status,
          address: row.subscription.address.label,
        }));
    return {
      name: customer.name,
      phone: customer.phone,
      language: customer.language,
      balance: customer.wallet?.balance ?? 0,
      autoTopUp: customer.wallet?.autoTopUp ?? false,
      autoTopUpAmount: customer.wallet?.autoTopUpAmount ?? null,
      pinSet: customer.pinHash !== null,
      unread,
      cutoff,
      today: on(today),
      tomorrow: on(tomorrow),
    };
  }

  async products(): Promise<{ id: string; name: string; unit: string; price: number; addon: boolean; category: string; imageUrl: string | null }[]> {
    const rows = await this.prisma.product.findMany({ where: { active: true, inApp: true }, orderBy: [{ addon: 'asc' }, { name: 'asc' }, { price: 'desc' }] });
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.name,
        unit: row.unit,
        price: row.price,
        addon: row.addon,
        category: row.category ?? 'OTHER',
        imageUrl: row.imageKey ? await this.storage.signedUrl(row.imageKey) : null,
      })),
    );
  }

  async check(body: unknown): Promise<{ id: string; name: string; slots: string[] }> {
    const point = parseBody(pointSchema, body);
    const zone = await this.zoneAt(point.lat, point.lng);
    return { id: zone.id, name: zone.name, slots: [...zone.slots] };
  }

  async addresses(header: string | undefined): Promise<
    { id: string; label: string; text: string; lat: string; lng: string; instructions: string; zone: string; slots: string[]; isDefault: boolean; plans: number; paused: boolean }[]
  > {
    const customerId = await this.customers.customerId(header);
    const [rows, plans] = await Promise.all([
      this.prisma.address.findMany({ where: { customerId }, include: { zone: true }, orderBy: [{ isDefault: 'desc' }, { label: 'asc' }] }),
      this.plans.list(header),
    ]);
    return rows.map((row) => {
      const here = plans.filter((plan) => plan.addressId === row.id);
      return {
        id: row.id,
        label: row.label,
        text: row.text,
        lat: row.lat.toString(),
        lng: row.lng.toString(),
        instructions: row.instructions ?? '',
        zone: row.zone.name,
        slots: row.zone.slots,
        isDefault: row.isDefault,
        plans: here.length,
        paused: here.length > 0 && here.every((plan) => plan.status === 'PAUSED'),
      };
    });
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
        isDefault: (await this.prisma.address.count({ where: { customerId } })) === 0,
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
    await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.address.updateMany({ where: { customerId }, data: { isDefault: false } });
      }
      await tx.address.update({
        where: { id },
        data: {
          label: input.label,
          text: input.text,
          instructions: input.instructions,
          zoneId,
          ...(input.isDefault ? { isDefault: true } : {}),
          ...(input.lat !== undefined ? { lat: coordinate(input.lat, 90) } : {}),
          ...(input.lng !== undefined ? { lng: coordinate(input.lng, 180) } : {}),
        },
      });
    });
    if (zoneId !== address.zoneId) {
      await this.refresh();
    }
    return { id };
  }

  /** Addresses stay while anything points at them, because bills and the ledger refer to those deliveries. */
  async removeAddress(header: string | undefined, id: string): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    await this.ownAddress(customerId, id);
    const used = await this.prisma.address.findFirst({
      where: { id, OR: [{ isDefault: true }, { subscriptions: { some: {} } }, { orders: { some: {} } }] },
      select: { id: true },
    });
    if (used) {
      throw new BadRequestException('This address has a plan or past orders, or is your default');
    }
    await this.prisma.address.delete({ where: { id } });
    return { id };
  }

  async addSubscription(header: string | undefined, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(subscriptionSchema, body);
    const start = await this.plans.openDay(input.startDate);
    const address = await this.ownAddress(customerId, input.addressId);
    this.requireSlot(await this.zoneById(address.zoneId), input.slot);
    const product = await this.product(input.productId);
    const row = await this.prisma.subscription.create({
      data: {
        customerId,
        addressId: address.id,
        productId: product.id,
        qtyPerDay: input.qty,
        slot: input.slot,
        days: weekdays(input.days),
        startDate: asDay(start),
        status: 'ACTIVE',
        changes: { create: { qtyPerDay: input.qty, slot: input.slot, status: 'ACTIVE', source: 'APP' } },
      },
    });
    await this.refresh();
    return { id: row.id };
  }

  /** Days past the cut-off keep the old plan. The planner holds them. */
  async patchSubscription(header: string | undefined, id: string, body: unknown): Promise<{ id: string; from: string }> {
    const input = parseBody(subscriptionPatchSchema, body);
    const row = await this.ownSubscription(await this.customers.customerId(header), id);
    if (row.status === 'CANCELLED') {
      throw new BadRequestException('This subscription is cancelled');
    }
    this.requireSlot(await this.zoneById(row.address.zoneId), input.slot);
    await this.prisma.subscription.update({
      where: { id },
      data: { qtyPerDay: input.qty, slot: input.slot, ...(input.days ? { days: weekdays(input.days) } : {}) },
    });
    await this.prisma.subscriptionChange.create({
      data: { subscriptionId: id, qtyPerDay: input.qty, slot: input.slot, status: row.status, source: 'APP' },
    });
    await this.refresh();
    return { id, from: await this.plans.openDay() };
  }

  async deliveries(
    header: string | undefined,
    from: string | undefined,
    to: string | undefined,
  ): Promise<{ id: string; subscriptionId: string; date: string; slot: string; qty: number; status: string; product: string; unit: string; price: number }[]> {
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
      subscriptionId: row.subscriptionId,
      product: row.subscription.product.name,
      unit: row.subscription.product.unit,
      price: row.unitPrice ?? row.subscription.product.price,
    }));
  }

  async delivery(header: string | undefined, id: string): Promise<{
    id: string;
    date: string;
    slot: string;
    qty: number;
    status: string;
    product: string;
    unit: string;
    riderName: string | null;
    deliveredAt: string | null;
    proof: { type: string; url: string | null } | null;
    rating: { stars: number; comment: string; tags: string[] } | null;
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
      unit: row.subscription.product.unit,
      riderName: row.rider?.name.split(' ')[0] ?? null,
      deliveredAt: row.status === 'DELIVERED' ? (row.proof?.createdAt ?? row.updatedAt).toISOString() : null,
      proof: row.proof ? { type: row.proof.type, url } : null,
      rating: row.rating ? { stars: row.rating.stars, comment: row.rating.comment ?? '', tags: row.rating.tags } : null,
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
      data: { deliveryId: row.id, customerId, stars: input.stars, comment: input.comment ? input.comment : null, tags: [...new Set(input.tags)] },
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
  ): Promise<{ id: string; number: number; total: number; discount: number; status: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(orderSchema, body);
    await this.requirePin(customerId, input.pin);
    const date = await this.plans.openDay(input.date);
    const address = await this.ownAddress(customerId, input.addressId);
    // Add-ons travel with the milk. Without a delivery they would be charged and never arrive.
    const carrier = await this.prisma.delivery.findFirst({
      where: { date: asDay(date), status: 'SCHEDULED', subscription: { customerId, addressId: address.id } },
      select: { id: true },
    });
    if (!carrier) {
      throw new BadRequestException('No delivery is planned there on that day');
    }
    const wallet = await this.prisma.wallet.findUnique({ where: { customerId } });
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    const priced: { productId: string; qty: number; unitPrice: number; amount: number }[] = [];
    for (const line of input.lines) {
      const product = await this.product(line.productId);
      priced.push({ productId: product.id, qty: line.qty, unitPrice: product.price, amount: line.qty * product.price });
    }
    const total = orderAmount(priced.map((line) => ({ qty: line.qty, price: line.unitPrice })));
    if (total === null || total < 1) {
      throw new BadRequestException('That order is empty');
    }
    // The order and any referral discount it claims are saved together.
    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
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
      const discount = this.referrals ? await this.referrals.claimForOrder(tx, customerId, created.id, priced) : 0;
      if (discount < 1) {
        return created;
      }
      return tx.order.update({ where: { id: created.id }, data: { discount, total: total - discount } });
    });
    try {
      await this.wallets.confirmOrder(order.id);
    } catch (error) {
      await this.prisma.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
      await this.referrals?.release('Order', order.id);
      throw error;
    }
    await this.tell(customerId, 'ORDER');
    return { id: order.id, number: order.number, total: order.total, discount: order.discount, status: 'CONFIRMED' };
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
      reference: input.reference,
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
    { id: string; number: number; from: string; to: string; total: number; status: string; kind: string }[]
  > {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.invoice.findMany({
      where: { customerId, status: { in: ['ISSUED', 'PAID'] } },
      orderBy: { createdAt: 'desc' },
      take: 26,
    });
    return rows.map((row) => ({
      id: row.id,
      number: row.number,
      from: dayIso(row.periodStart),
      to: dayIso(row.periodEnd),
      total: row.total,
      status: row.status,
      kind: row.kind,
    }));
  }

  async family(header: string | undefined): Promise<{ id: string; name: string; phone: string; relation: string; notify: boolean; canReceive: boolean }[]> {
    const customerId = await this.customers.customerId(header);
    const rows = await this.prisma.familyContact.findMany({ where: { customerId }, orderBy: { name: 'asc' } });
    return rows.map((row) => ({ id: row.id, name: row.name, phone: row.phone, relation: row.relation ?? '', notify: row.notify, canReceive: row.canReceive }));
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
      const row = await this.prisma.familyContact.create({ data: { customerId, name: input.name, phone, relation: input.relation ?? null, notify: input.notify, canReceive: input.canReceive } });
      return { id: row.id };
    } catch (error) {
      if (isUnique(error)) {
        throw new BadRequestException('That phone is already saved');
      }
      throw error;
    }
  }

  async patchFamily(header: string | undefined, id: string, body: unknown): Promise<{ id: string }> {
    const customerId = await this.customers.customerId(header);
    const input = parseBody(familyPatchSchema, body);
    const saved = await this.prisma.familyContact.updateMany({
      where: { id, customerId },
      data: { name: input.name, relation: input.relation ?? null, notify: input.notify, canReceive: input.canReceive },
    });
    if (saved.count === 0) {
      throw new NotFoundException('Not found');
    }
    return { id };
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

  /** Opens an account for a phone that passed the SMS code, and signs it in. The first plan is chosen next. */
  async onboard(body: unknown): Promise<CustomerSessionResult> {
    const input = parseBody(onboardSchema, body);
    const phone = await this.customers.signUpPhone(input.signUpToken);
    const zone = await this.zoneAt(input.lat, input.lng);
    const referrer = input.referralCode && this.referrals ? await this.referrals.referrerFor(input.referralCode, phone) : null;
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: { name: input.name, phone, contactEmail: input.email ? input.email : null, language: input.language, status: 'ACTIVE', billingMode: 'WALLET' },
        });
        await tx.wallet.create({ data: { id: `wal_${customer.id}`, customerId: customer.id, balance: 0 } });
        await this.referrals?.onSignUp(tx, customer.id, referrer);
        await tx.address.create({
          data: {
            customerId: customer.id,
            label: input.label,
            text: input.text,
            instructions: input.instructions ?? null,
            lat: coordinate(input.lat, 90),
            lng: coordinate(input.lng, 180),
            zoneId: zone.id,
            isDefault: true,
          },
        });
        await tx.lead.updateMany({ where: { phone }, data: { status: 'CONVERTED', customerId: customer.id } });
        return customer.id;
      });
      return await this.customers.open(id);
    } catch (error) {
      if (isUnique(error)) {
        throw new BadRequestException('This phone already has an account');
      }
      throw error;
    }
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
