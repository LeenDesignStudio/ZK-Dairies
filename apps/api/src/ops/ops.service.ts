import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { customerPhone } from '../customer-auth/otp.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { stockOnHand, type StockKind } from '../inventory/balance.js';
import { asDay } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { refundReview } from '../privacy/rules.js';
import { WalletService } from '../wallet/wallet.service.js';
import { MAPS } from '../providers/tokens.js';
import type { MapsProvider } from '../providers/types.js';
import { canMarkPaid, payoutAmount } from './payout.js';
import { canDecide, matchSettlement, parseSettlement, polygonFromPoints } from './rules.js';

const reasonSchema = z.string().trim().min(1).max(200);
const pointSchema = z.object({ lat: z.number().finite(), lng: z.number().finite() });
const slotsSchema = z.array(z.enum(['MORNING', 'EVENING'])).min(1).max(2);

const adjustmentSchema = z.object({
  amount: z.number().int().min(-100_000_000).max(100_000_000),
  reason: reasonSchema,
});

const refundSchema = z.object({
  amount: z.number().int().positive().max(100_000_000),
  reason: reasonSchema,
  dispute: z.boolean().optional(),
});

const decisionSchema = z.object({ decision: z.enum(['approve', 'reject']) });

const settlementSchema = z.object({ csv: z.string().trim().min(1).max(2_000_000) });

const productSchema = z.object({
  name: z.string().trim().min(1).max(80),
  unit: z.string().trim().min(1).max(20),
  price: z.number().int().positive().max(100_000_000),
  addon: z.boolean(),
});

const productPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  price: z.number().int().positive().max(100_000_000).optional(),
  active: z.boolean().optional(),
  addon: z.boolean().optional(),
});

const stockSchema = z.object({
  qty: z.number().int().positive().max(100_000),
  expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

type CatalogProduct = { id: string; name: string; unit: string; price: number; active: boolean; addon: boolean; onHand: number };
type CatalogRules = { changeCutoff: string; weekday: number; hour: number; reminderDays: number[] };

function clockSetting(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : fallback;
}

function hourSetting(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23 ? value : fallback;
}

function weekdaySetting(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6 ? value : 1;
}

function reminderDaysSetting(value: unknown): number[] {
  const fallback = [2, 5, 7];
  if (!Array.isArray(value)) {
    return fallback;
  }
  const days = value.filter((item): item is number => typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 60);
  const unique = [...new Set(days)].sort((left, right) => left - right);
  return unique.length > 0 ? unique : fallback;
}

const zoneSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slots: slotsSchema,
  points: z.array(pointSchema).min(3).max(40),
  minBalance: z.number().int().min(0).max(100_000_000).optional(),
});

const riderSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(8).max(20),
  zoneIds: z.array(z.string().min(1)).max(20).optional(),
});

const segmentSchema = z.object({
  name: z.string().trim().min(1).max(80),
  status: z.enum(['ACTIVE', 'PAUSED', 'INACTIVE']).optional(),
  language: z.enum(['EN', 'UR']).optional(),
});

@Injectable()
export class OpsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WalletService) private readonly wallets: WalletService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Optional() @Inject(MAPS) private readonly maps?: MapsProvider,
  ) {}

  async searchWallets(query: string): Promise<{ id: string; customerId: string; name: string; phone: string; balance: number; status: string }[]> {
    const q = query.trim();
    const wallets = await this.prisma.wallet.findMany({
      where: q.length === 0 ? {} : { customer: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { phone: q }] } },
      include: { customer: true },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    return wallets.map((wallet) => ({
      id: wallet.id,
      customerId: wallet.customerId,
      name: wallet.customer.name,
      phone: wallet.customer.phone,
      balance: wallet.balance,
      status: wallet.status,
    }));
  }

  async wallet(id: string): Promise<{
    id: string;
    customerId: string;
    name: string;
    phone: string;
    balance: number;
    status: string;
    entries: { id: string; amount: number; type: string; createdBy: string | null; approvalId: string | null; at: string }[];
    refunds: { id: string; amount: number; status: string; reason: string; dispute: boolean }[];
    approvals: { id: string; kind: string; status: string; amount: number | null; reason: string; requestedBy: string; decidedBy: string | null }[];
  }> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { id },
      include: {
        customer: true,
        entries: { orderBy: { createdAt: 'desc' }, take: 40 },
        refunds: { orderBy: { createdAt: 'desc' }, take: 20 },
        approvals: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!wallet) {
      throw new NotFoundException('Not found');
    }
    return {
      id: wallet.id,
      customerId: wallet.customerId,
      name: wallet.customer.name,
      phone: wallet.customer.phone,
      balance: wallet.balance,
      status: wallet.status,
      entries: wallet.entries.map((entry) => ({
        id: entry.id,
        amount: entry.amount,
        type: entry.type,
        createdBy: entry.createdBy,
        approvalId: entry.approvalId,
        at: entry.createdAt.toISOString(),
      })),
      refunds: wallet.refunds.map((refund) => ({
        id: refund.id,
        amount: refund.amount,
        status: refund.status,
        reason: refund.reason,
        dispute: refund.dispute,
      })),
      approvals: wallet.approvals.map((approval) => ({
        id: approval.id,
        kind: approval.kind,
        status: approval.status,
        amount: approval.amount,
        reason: approval.reason,
        requestedBy: approval.requestedBy,
        decidedBy: approval.decidedBy,
      })),
    };
  }

  async requestAdjustment(walletId: string, body: unknown, userId: string): Promise<{ id: string; status: string }> {
    const input = parseBody(adjustmentSchema, body);
    if (input.amount === 0) {
      throw new BadRequestException('Amount cannot be zero');
    }
    await this.requireWallet(walletId);
    const row = await this.prisma.approval.create({
      data: { kind: 'ADJUSTMENT', walletId, amount: input.amount, reason: input.reason, requestedBy: userId },
    });
    return { id: row.id, status: row.status };
  }

  async requestRefund(walletId: string, body: unknown, userId: string): Promise<{ id: string; status: string }> {
    const input = parseBody(refundSchema, body);
    await this.requireWallet(walletId);
    const dispute = input.dispute === true;
    const row = await this.prisma.approval.create({
      data: {
        kind: dispute ? 'DISPUTE' : 'REFUND',
        walletId,
        amount: input.amount,
        reason: input.reason,
        requestedBy: userId,
        refunds: { create: { walletId, amount: input.amount, reason: input.reason, dispute } },
      },
    });
    await this.noteRefundPromo(walletId, row.id);
    return { id: row.id, status: row.status };
  }

  async decide(id: string, body: unknown, userId: string): Promise<{ id: string; status: string }> {
    const input = parseBody(decisionSchema, body);
    const row = await this.prisma.approval.findUnique({ where: { id }, include: { wallet: true, refunds: true } });
    if (!row || !row.wallet || row.amount === null) {
      throw new NotFoundException('Not found');
    }
    const gate = canDecide(row.requestedBy, userId, row.status);
    if (gate === 'self') {
      throw new BadRequestException('Someone else has to approve this');
    }
    if (gate === 'closed') {
      throw new ConflictException('This request is already decided');
    }
    if (input.decision === 'reject') {
      await this.prisma.approval.update({
        where: { id },
        data: { status: 'REJECTED', decidedBy: userId, decidedAt: new Date() },
      });
      if (row.refunds[0]) {
        await this.prisma.refund.update({ where: { id: row.refunds[0].id }, data: { status: 'REJECTED' } });
      }
      return { id, status: 'REJECTED' };
    }
    const key = `approval:${id}`;
    if (row.kind === 'ADJUSTMENT') {
      await this.wallets.adjust({
        customerId: row.wallet.customerId,
        amount: row.amount,
        approvalId: id,
        idempotencyKey: key,
        createdBy: userId,
      });
    } else {
      await this.wallets.refundToWallet({
        customerId: row.wallet.customerId,
        amount: row.amount,
        approvalId: id,
        idempotencyKey: key,
        createdBy: userId,
      });
      if (row.refunds[0]) {
        await this.prisma.refund.update({ where: { id: row.refunds[0].id }, data: { status: 'APPROVED' } });
      }
    }
    await this.prisma.approval.update({
      where: { id },
      data: { status: 'APPROVED', decidedBy: userId, decidedAt: new Date() },
    });
    return { id, status: 'APPROVED' };
  }

  async settle(body: unknown) {
    const input = parseBody(settlementSchema, body);
    const parsed = parseSettlement(input.csv);
    if (parsed.lines.length === 0 && parsed.errors.length > 0) {
      throw new BadRequestException(parsed.errors[0] ?? 'The file needs gatewayRef and amount columns');
    }
    const topups = await this.prisma.topUp.findMany({ select: { id: true, gatewayRef: true, amount: true, status: true } });
    return { errors: parsed.errors, hits: matchSettlement(parsed.lines, topups) };
  }

  async products(): Promise<{ products: CatalogProduct[]; rules: CatalogRules }> {
    const [products, movements, settings] = await Promise.all([
      this.prisma.product.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.stockMovement.findMany({ include: { product: true } }),
      this.prisma.setting.findMany({
        where: { key: { in: ['cutoff.changes', 'billing.weekday', 'billing.hour', 'billing.reminderDays'] } },
      }),
    ]);
    const totals = stockOnHand(
      movements.flatMap((row) => {
        const kind = stockKind(row.type);
        return kind
          ? [{ productId: row.productId, name: row.product.name, unit: row.product.unit, type: kind, qty: row.qty, date: row.date.toISOString().slice(0, 10) }]
          : [];
      }),
      businessDateIso(new Date()),
    );
    const onHand = new Map(totals.map((row) => [row.productId, row.onHand]));
    const setting = (key: string) => settings.find((row) => row.key === key)?.value;
    return {
      products: products.map((product) => ({
        id: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        active: product.active,
        addon: product.addon,
        onHand: onHand.get(product.id) ?? 0,
      })),
      rules: {
        changeCutoff: clockSetting(setting('cutoff.changes'), '21:00'),
        weekday: weekdaySetting(setting('billing.weekday')),
        hour: hourSetting(setting('billing.hour'), 6),
        reminderDays: reminderDaysSetting(setting('billing.reminderDays')),
      },
    };
  }

  async saveProduct(body: unknown): Promise<{ id: string }> {
    const input = parseBody(productSchema, body);
    const row = await this.prisma.product.create({ data: input });
    return { id: row.id };
  }

  async setProduct(id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(productPatchSchema, body);
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('Not found');
    }
    await this.prisma.product.update({ where: { id }, data: input });
    return { id };
  }

  receiveStock(id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(stockSchema, body);
    return this.inventory.receive({
      date: businessDateIso(new Date()),
      productId: id,
      qty: input.qty,
      expiry: input.expiry,
      source: 'addon',
    });
  }

  async zones(): Promise<{ id: string; name: string; active: boolean; slots: string[]; minBalance: number; polygon: unknown; riders: number; customers: number }[]> {
    const rows = await this.prisma.zone.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { riders: true } }, addresses: { select: { customerId: true } } },
    });
    return rows.map((zone) => ({
      id: zone.id,
      name: zone.name,
      active: zone.active,
      slots: zone.slots,
      minBalance: zone.minBalance,
      polygon: zone.polygon,
      riders: zone._count.riders,
      customers: new Set(zone.addresses.map((address) => address.customerId)).size,
    }));
  }

  async saveZone(body: unknown): Promise<{ id: string }> {
    const input = parseBody(zoneSchema, body);
    const polygon = polygonFromPoints(input.points);
    if (!polygon) {
      throw new BadRequestException('A zone needs at least three points');
    }
    try {
      const row = await this.prisma.zone.create({
        data: { name: input.name, slots: input.slots, polygon, minBalance: input.minBalance ?? 0 },
      });
      return { id: row.id };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That zone name is already used');
      }
      throw error;
    }
  }

  async setZone(id: string, body: unknown): Promise<{ id: string }> {
    const input = parseBody(
      z.object({
        active: z.boolean().optional(),
        slots: slotsSchema.optional(),
        points: z.array(pointSchema).min(3).max(40).optional(),
        minBalance: z.number().int().min(0).max(100_000_000).optional(),
      }),
      body,
    );
    const zone = await this.prisma.zone.findUnique({ where: { id } });
    if (!zone) {
      throw new NotFoundException('Not found');
    }
    const polygon = input.points ? polygonFromPoints(input.points) : undefined;
    if (input.points && !polygon) {
      throw new BadRequestException('A zone needs at least three points');
    }
    const data: Prisma.ZoneUpdateInput = {};
    if (input.active !== undefined) {
      data.active = input.active;
    }
    if (input.slots !== undefined) {
      data.slots = input.slots;
    }
    if (input.minBalance !== undefined) {
      data.minBalance = input.minBalance;
    }
    if (polygon) {
      data.polygon = polygon;
    }
    await this.prisma.zone.update({ where: { id }, data });
    return { id };
  }

  async live() {
    const today = asDay(businessDateIso(new Date()));
    const riders = await this.prisma.rider.findMany({
      where: { active: true, shifts: { some: { endedAt: null } } },
      include: {
        locations: { orderBy: { recordedAt: 'desc' }, take: 1 },
        deliveries: { where: { date: today }, select: { status: true } },
        zones: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
        cashCollections: { where: { date: today }, select: { amount: true } },
      },
      orderBy: { name: 'asc' },
    });
    return riders.map((rider) => {
      const point = rider.locations[0];
      return {
        id: rider.id,
        name: rider.name,
        zones: rider.zones,
        cashPaisa: rider.cashCollections.reduce((sum, row) => sum + row.amount, 0),
        lat: point ? point.lat.toString() : null,
        lng: point ? point.lng.toString() : null,
        at: point ? point.recordedAt.toISOString() : null,
        delivered: rider.deliveries.filter((row) => row.status === 'DELIVERED').length,
        failed: rider.deliveries.filter((row) => row.status === 'FAILED').length,
        open: rider.deliveries.filter((row) => row.status === 'OUT' || row.status === 'SCHEDULED').length,
      };
    });
  }

  mapInfo(): { attribution: string } {
    return { attribution: this.maps?.attribution() ?? 'OpenStreetMap' };
  }

  async mapTile(z: number, x: number, y: number): Promise<{ body: Uint8Array; contentType: string }> {
    if (!this.maps || !tileIndex(z, x, y)) {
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

  async setRate(id: string, ratePaisa: number): Promise<{ id: string; ratePaisa: number }> {
    const rider = await this.prisma.rider.findUnique({ where: { id } });
    if (!rider) {
      throw new NotFoundException('Not found');
    }
    await this.prisma.rider.update({ where: { id }, data: { payoutRatePaisa: ratePaisa } });
    return { id, ratePaisa };
  }

  async openPayout(riderId: string, from: string, to: string): Promise<{ id: string; amount: number; deliveries: number }> {
    const rider = await this.prisma.rider.findUnique({ where: { id: riderId } });
    if (!rider) {
      throw new NotFoundException('Not found');
    }
    const deliveries = await this.prisma.delivery.count({
      where: { riderId, status: 'DELIVERED', date: { gte: asDay(from), lte: asDay(to) } },
    });
    const amount = payoutAmount(deliveries, rider.payoutRatePaisa);
    if (amount === null) {
      throw new BadRequestException('Set a per-delivery rate first');
    }
    const existing = await this.prisma.riderPayout.findUnique({
      where: { riderId_periodStart_periodEnd: { riderId, periodStart: asDay(from), periodEnd: asDay(to) } },
    });
    if (existing) {
      return { id: existing.id, amount: existing.amount, deliveries: existing.deliveries };
    }
    const row = await this.prisma.riderPayout.create({
      data: { riderId, periodStart: asDay(from), periodEnd: asDay(to), deliveries, ratePaisa: rider.payoutRatePaisa, amount },
    });
    return { id: row.id, amount: row.amount, deliveries: row.deliveries };
  }

  async markPaid(id: string, actorId: string): Promise<{ id: string }> {
    const row = await this.prisma.riderPayout.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException('Not found');
    }
    if (!canMarkPaid(row.status)) {
      throw new BadRequestException('That statement is already paid');
    }
    await this.prisma.riderPayout.update({ where: { id }, data: { status: 'PAID', paidAt: new Date(), paidBy: actorId } });
    return { id };
  }

  async riders() {
    const rows = await this.prisma.rider.findMany({ orderBy: { name: 'asc' }, include: { zones: true } });
    return rows.map((rider) => ({
      id: rider.id,
      name: rider.name,
      phone: rider.phone,
      active: rider.active,
      zones: rider.zones.map((zone) => zone.name),
    }));
  }

  async saveRider(body: unknown): Promise<{ id: string }> {
    const input = parseBody(riderSchema, body);
    const phone = customerPhone(input.phone);
    if (!phone) {
      throw new BadRequestException('Enter a phone number');
    }
    try {
      const row = await this.prisma.rider.create({
        data: {
          name: input.name,
          phone,
          zones: { connect: (input.zoneIds ?? []).map((id) => ({ id })) },
        },
      });
      return { id: row.id };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This phone is already a rider');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Not found');
      }
      throw error;
    }
  }

  async rider(id: string): Promise<{
    id: string;
    name: string;
    phone: string;
    active: boolean;
    payoutRatePaisa: number;
    devices: { id: string; deviceId: string; approved: boolean }[];
    shifts: { id: string; startedAt: string; endedAt: string | null }[];
    routes: { id: string; slot: string; stops: number }[];
    payout: { expected: number; collected: number; handed: number; variance: number; closed: boolean } | null;
    reports: { id: string; kind: string; body: string; at: string }[];
  }> {
    const today = asDay(businessDateIso(new Date()));
    const rider = await this.prisma.rider.findUnique({
      where: { id },
      include: {
        devices: { orderBy: { createdAt: 'desc' } },
        shifts: { orderBy: { startedAt: 'desc' }, take: 7 },
        routes: { where: { date: today }, include: { stops: true } },
        reconciliationDays: { where: { date: today }, take: 1 },
        reports: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!rider) {
      throw new NotFoundException('Not found');
    }
    const day = rider.reconciliationDays[0];
    return {
      id: rider.id,
      name: rider.name,
      phone: rider.phone,
      active: rider.active,
      payoutRatePaisa: rider.payoutRatePaisa,
      devices: rider.devices.map((device) => ({ id: device.id, deviceId: device.deviceId, approved: device.approved })),
      shifts: rider.shifts.map((shift) => ({
        id: shift.id,
        startedAt: shift.startedAt.toISOString(),
        endedAt: shift.endedAt ? shift.endedAt.toISOString() : null,
      })),
      routes: rider.routes.map((route) => ({ id: route.id, slot: route.slot, stops: route.stops.length })),
      payout: day
        ? { expected: day.expectedAmount, collected: day.collectedAmount, handed: day.handedAmount, variance: day.variance, closed: day.closedAt !== null }
        : null,
      reports: rider.reports.map((report) => ({ id: report.id, kind: report.kind, body: report.body, at: report.createdAt.toISOString() })),
    };
  }

  async reports(): Promise<{ id: string; rider: string; kind: string; body: string; at: string }[]> {
    const rows = await this.prisma.riderReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { rider: true },
    });
    return rows.map((report) => ({
      id: report.id,
      rider: report.rider.name,
      kind: report.kind,
      body: report.body,
      at: report.createdAt.toISOString(),
    }));
  }

  async segments() {
    const rows = await this.prisma.segment.findMany({ orderBy: { name: 'asc' } });
    const counts = await Promise.all(rows.map((row) => this.prisma.customer.count({ where: segmentWhere(row.rule) })));
    return rows.map((row, index) => ({ id: row.id, name: row.name, rule: row.rule, customers: counts[index] ?? 0 }));
  }

  async saveSegment(body: unknown): Promise<{ id: string }> {
    const input = parseBody(segmentSchema, body);
    if (!input.status && !input.language) {
      throw new BadRequestException('Choose who is in this segment');
    }
    const rule = { ...(input.status ? { status: input.status } : {}), ...(input.language ? { language: input.language } : {}) };
    try {
      const row = await this.prisma.segment.create({ data: { name: input.name, rule } });
      return { id: row.id };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That segment name is already used');
      }
      throw error;
    }
  }

  private async noteRefundPromo(walletId: string, approvalId: string): Promise<void> {
    try {
      const wallet = await this.prisma.wallet.findUnique({ where: { id: walletId }, select: { customerId: true } });
      if (!wallet) {
        return;
      }
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const promo = await this.prisma.promoRedemption.findFirst({
        where: { customerId: wallet.customerId, createdAt: { gte: since } },
      });
      const reason = refundReview(promo !== null);
      if (!reason) {
        return;
      }
      await this.prisma.rewardReview.create({
        data: {
          customerId: wallet.customerId,
          kind: 'REFUND',
          amount: 0,
          reason,
          refType: 'Approval',
          refId: approvalId,
          idempotencyKey: `refund-promo:${approvalId}`,
        },
      });
    } catch (error) {
      console.error(`Refund review: ${error instanceof Error ? error.message : 'failed'}`);
    }
  }

  private async requireWallet(id: string): Promise<void> {
    const wallet = await this.prisma.wallet.findUnique({ where: { id } });
    if (!wallet) {
      throw new NotFoundException('Not found');
    }
  }
}

function tileIndex(z: number, x: number, y: number): boolean {
  if (!Number.isInteger(z) || z < 0 || z > 19) {
    return false;
  }
  const size = 2 ** z;
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
}

function stockKind(value: string): StockKind | null {
  if (value === 'IN' || value === 'OUT_TO_ROUTE' || value === 'RETURN' || value === 'WASTE') {
    return value;
  }
  return null;
}

function segmentWhere(rule: unknown): Prisma.CustomerWhereInput {
  if (typeof rule !== 'object' || rule === null) {
    return {};
  }
  const row = rule as { status?: unknown; language?: unknown };
  const where: Prisma.CustomerWhereInput = {};
  if (row.status === 'INACTIVE') {
    where.status = 'INACTIVE';
  } else if (row.status === 'ACTIVE') {
    where.status = 'ACTIVE';
    where.subscriptions = { some: { status: 'ACTIVE' } };
  } else if (row.status === 'PAUSED') {
    where.subscriptions = { some: { status: 'PAUSED' } };
  }
  if (row.language === 'EN' || row.language === 'UR') {
    where.language = row.language;
  }
  return where;
}
