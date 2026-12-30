import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { z } from 'zod';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { parseBody } from '../parse.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  DEFAULT_SETTINGS,
  REFERRAL_SCOPES,
  friendDiscount,
  isScope,
  newReferralCode,
  normalCode,
  scopeCovers,
  splitDiscount,
  type ChargeKind,
  type ReferralSettings,
} from './rules.js';

const KEYS = {
  active: 'signupReferral.active',
  friendScope: 'signupReferral.friendScope',
  friendMax: 'signupReferral.friendMax',
  referrerAmount: 'signupReferral.referrerAmount',
  referrerScope: 'signupReferral.referrerScope',
} as const;

const MAX_PAISA = 100_000_000;
const DISCOUNT_REASON = 'Referral discount';

const settingsSchema = z.object({
  active: z.boolean().optional(),
  friendScope: z.enum(REFERRAL_SCOPES).optional(),
  friendMax: z.number().int().min(0).max(MAX_PAISA).optional(),
  referrerAmount: z.number().int().min(0).max(MAX_PAISA).optional(),
  referrerScope: z.enum(REFERRAL_SCOPES).optional(),
});

const rateSchema = z.object({
  perUnit: z.number().int().min(0).max(MAX_PAISA),
  active: z.boolean().optional(),
});

const checkSchema = z.object({
  signUpToken: z.string().min(20),
  code: z.string().trim().min(4).max(20),
});

type Db = PrismaClient | Prisma.TransactionClient;
type Side = 'friend' | 'referrer';
type PricedLine = { productId: string; qty: number; amount: number };

export type ReferralRateRow = { productId: string; product: string; unit: string; price: number; perUnit: number; active: boolean };
export type SignupReferralRow = {
  id: string;
  code: string;
  referrer: string;
  friend: string;
  joinedAt: Date;
  friendAmount: number | null;
  friendAppliedAt: Date | null;
  referrerAmount: number | null;
  referrerAppliedAt: Date | null;
};
export type MyReferral = {
  active: boolean;
  code: string;
  referrerAmount: number;
  friendMax: number;
  friendScope: string;
  referrerScope: string;
  rates: { productId: string; product: string; unit: string; perUnit: number }[];
  joined: number;
  ordered: number;
  saved: number;
  waiting: number;
  /** The customer's own signup discount, when they joined with a friend's code. */
  welcome: { status: 'WAITING' | 'USED'; amount: number | null } | null;
};

/**
 * Signup referrals, kept apart from the older wallet-credit referral codes.
 * Every customer has one code. A friend who signs up with it saves on each unit of their first order,
 * and once they have, the referrer saves on their next order. Staff set every amount and which orders count.
 */
@Injectable()
export class SignupReferralService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WalletService) private readonly wallets: WalletService,
    @Inject(CustomerAuthService) private readonly customers: CustomerAuthService,
  ) {}

  // Staff

  async settings(): Promise<ReferralSettings> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: Object.values(KEYS) } } });
    const value = (key: string) => rows.find((row) => row.key === key)?.value;
    const active = value(KEYS.active);
    const friendScope = value(KEYS.friendScope);
    const referrerScope = value(KEYS.referrerScope);
    return {
      active: typeof active === 'boolean' ? active : DEFAULT_SETTINGS.active,
      friendScope: isScope(friendScope) ? friendScope : DEFAULT_SETTINGS.friendScope,
      friendMax: paisa(value(KEYS.friendMax), DEFAULT_SETTINGS.friendMax),
      referrerAmount: paisa(value(KEYS.referrerAmount), DEFAULT_SETTINGS.referrerAmount),
      referrerScope: isScope(referrerScope) ? referrerScope : DEFAULT_SETTINGS.referrerScope,
    };
  }

  async updateSettings(body: unknown): Promise<ReferralSettings> {
    const input = parseBody(settingsSchema, body);
    const writes = Object.entries(input).flatMap(([name, value]) =>
      value === undefined ? [] : [{ key: KEYS[name as keyof typeof KEYS], value }],
    );
    await this.prisma.$transaction(
      writes.map((row) => this.prisma.setting.upsert({ where: { key: row.key }, create: row, update: { value: row.value } })),
    );
    return this.settings();
  }

  /** Every product on sale, with what a friend saves on each unit of it. */
  async rates(): Promise<ReferralRateRow[]> {
    const products = await this.prisma.product.findMany({
      where: { active: true },
      include: { referralRate: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }, { price: 'desc' }],
    });
    return products.map((product) => ({
      productId: product.id,
      product: product.name,
      unit: product.unit,
      price: product.price,
      perUnit: product.referralRate?.perUnit ?? 0,
      active: product.referralRate?.active ?? false,
    }));
  }

  /** Zero takes the product out of the discount. */
  async setRate(productId: string, body: unknown): Promise<{ productId: string; perUnit: number; active: boolean }> {
    const input = parseBody(rateSchema, body);
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    if (input.perUnit > product.price) {
      throw new BadRequestException('The discount is more than the price');
    }
    if (input.perUnit === 0) {
      await this.prisma.referralRate.deleteMany({ where: { productId } });
      return { productId, perUnit: 0, active: false };
    }
    const active = input.active ?? true;
    await this.prisma.referralRate.upsert({
      where: { productId },
      create: { productId, perUnit: input.perUnit, active },
      update: { perUnit: input.perUnit, active },
    });
    return { productId, perUnit: input.perUnit, active };
  }

  async list(): Promise<{
    rows: SignupReferralRow[];
    summary: { joined: number; ordered: number; friendSaved: number; referrerSaved: number };
  }> {
    const [rows, joined, ordered, friend, referrer] = await Promise.all([
      this.prisma.signupReferral.findMany({
        include: { referrer: { select: { name: true } }, referee: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.signupReferral.count(),
      this.prisma.signupReferral.count({ where: { friendAppliedAt: { not: null } } }),
      this.prisma.signupReferral.aggregate({ where: { friendAppliedAt: { not: null } }, _sum: { friendAmount: true } }),
      this.prisma.signupReferral.aggregate({ where: { referrerAppliedAt: { not: null } }, _sum: { referrerAmount: true } }),
    ]);
    return {
      rows: rows.map((row) => ({
        id: row.id,
        code: row.code,
        referrer: row.referrer.name,
        friend: row.referee.name,
        joinedAt: row.createdAt,
        friendAmount: row.friendAppliedAt ? row.friendAmount : null,
        friendAppliedAt: row.friendAppliedAt,
        referrerAmount: row.referrerAppliedAt ? row.referrerAmount : null,
        referrerAppliedAt: row.referrerAppliedAt,
      })),
      summary: {
        joined,
        ordered,
        friendSaved: friend._sum.friendAmount ?? 0,
        referrerSaved: referrer._sum.referrerAmount ?? 0,
      },
    };
  }

  // Customers

  async mine(header: string | undefined): Promise<MyReferral> {
    const customerId = await this.customers.customerId(header);
    const [code, settings, rates, made, welcome] = await Promise.all([
      this.codeFor(customerId),
      this.settings(),
      this.prisma.referralRate.findMany({ where: { active: true, perUnit: { gt: 0 } }, include: { product: true } }),
      this.prisma.signupReferral.findMany({ where: { referrerId: customerId } }),
      this.prisma.signupReferral.findUnique({ where: { refereeId: customerId } }),
    ]);
    const ordered = made.filter((row) => row.friendAppliedAt !== null);
    return {
      active: settings.active,
      code,
      referrerAmount: settings.referrerAmount,
      friendMax: settings.friendMax,
      friendScope: settings.friendScope,
      referrerScope: settings.referrerScope,
      rates: rates
        .filter((row) => row.product.active)
        .map((row) => ({ productId: row.productId, product: row.product.name, unit: row.product.unit, perUnit: row.perUnit })),
      joined: made.length,
      ordered: ordered.length,
      saved: made.reduce((sum, row) => sum + (row.referrerAppliedAt ? (row.referrerAmount ?? 0) : 0), 0),
      waiting: ordered.filter((row) => row.referrerAppliedAt === null).length,
      welcome: welcome
        ? { status: welcome.friendAppliedAt ? 'USED' : 'WAITING', amount: welcome.friendAppliedAt ? welcome.friendAmount : null }
        : null,
    };
  }

  /** The customer's code. A customer opened before codes, or by staff, gets one the first time it is asked for. */
  async codeFor(customerId: string): Promise<string> {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { referralCode: true } });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    if (customer.referralCode) {
      return customer.referralCode;
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newReferralCode();
      const set = await this.prisma.customer
        .updateMany({ where: { id: customerId, referralCode: null }, data: { referralCode: code } })
        .catch((error: unknown) => {
          if (isUnique(error)) {
            return null;
          }
          throw error;
        });
      if (set) {
        const saved = await this.prisma.customer.findUniqueOrThrow({ where: { id: customerId }, select: { referralCode: true } });
        if (saved.referralCode) {
          return saved.referralCode;
        }
      }
    }
    throw new BadRequestException('A referral code could not be created');
  }

  /** Lets the signup screen say a code is wrong before the address step. */
  async check(body: unknown): Promise<{ valid: true }> {
    const input = parseBody(checkSchema, body);
    const phone = await this.customers.signUpPhone(input.signUpToken);
    await this.referrerFor(input.code, phone);
    return { valid: true };
  }

  /** The referrer behind a typed code, for a phone that is signing up. */
  async referrerFor(text: string, phone: string): Promise<{ id: string; code: string }> {
    const code = normalCode(text);
    const referrer = code.length >= 4 ? await this.prisma.customer.findUnique({ where: { referralCode: code } }) : null;
    if (!referrer || referrer.status !== 'ACTIVE') {
      throw new BadRequestException('Referral code is not valid');
    }
    if (referrer.phone === phone) {
      throw new BadRequestException('You cannot use your own referral code');
    }
    return { id: referrer.id, code };
  }

  /** Gives a new customer a code, and links them to the friend whose code they used. Runs inside the signup transaction. */
  async onSignUp(tx: Prisma.TransactionClient, customerId: string, referrer: { id: string; code: string } | null): Promise<void> {
    await tx.customer.update({ where: { id: customerId }, data: { referralCode: await this.freeCode(tx) } });
    if (referrer) {
      await tx.signupReferral.create({ data: { code: referrer.code, referrerId: referrer.id, refereeId: customerId } });
    }
  }

  // Discounts

  /**
   * Claims the discounts an add-on order earns and returns how much comes off. Runs inside the order transaction,
   * so a claim and the order are saved together. Release them if the order is not charged.
   */
  async claimForOrder(tx: Prisma.TransactionClient, customerId: string, orderId: string, lines: readonly PricedLine[]): Promise<number> {
    const gross = lines.reduce((sum, line) => sum + line.amount, 0);
    const split = await this.offer(tx, customerId, 'ORDER', lines, gross);
    let total = 0;
    for (const side of ['friend', 'referrer'] as const) {
      const pick = split[side];
      if (pick && (await this.claim(tx, side, pick.id, pick.amount, 'Order', orderId))) {
        total += pick.amount;
      }
    }
    return total;
  }

  /**
   * Takes the discount off a delivered subscription stop. Wallet customers get it back on the wallet straight after the
   * charge; invoice customers see it as a line on their next invoice.
   */
  async onDelivery(deliveryId: string): Promise<void> {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: { subscription: { include: { customer: { select: { id: true, billingMode: true } } } } },
    });
    if (!delivery || delivery.status !== 'DELIVERED' || delivery.qty < 1) {
      return;
    }
    const customer = delivery.subscription.customer;
    const gross = delivery.qty * (delivery.unitPrice ?? 0);
    const lines = [{ productId: delivery.subscription.productId, qty: delivery.qty, amount: gross }];
    const split = await this.offer(this.prisma, customer.id, 'DELIVERY', lines, gross);
    for (const side of ['friend', 'referrer'] as const) {
      const pick = split[side];
      if (!pick || !(await this.claim(this.prisma, side, pick.id, pick.amount, 'Delivery', deliveryId))) {
        continue;
      }
      try {
        if (customer.billingMode === 'INVOICE') {
          await this.prisma.billingAdjustment.create({
            data: { customerId: customer.id, type: 'CREDIT', amount: pick.amount, reason: DISCOUNT_REASON, approved: true },
          });
        } else {
          await this.wallets.grant({
            customerId: customer.id,
            amount: pick.amount,
            type: 'REFERRAL',
            refType: 'Delivery',
            refId: deliveryId,
            idempotencyKey: `signup-referral:${pick.id}:${side}`,
          });
        }
      } catch (error) {
        await this.releaseOne(side, pick.id);
        throw error;
      }
    }
  }

  /** A cancelled order gives its discounts back, so they come off the next order instead. */
  async release(refType: 'Order', refId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.signupReferral.updateMany({
        where: { friendRefType: refType, friendRefId: refId },
        data: { friendAppliedAt: null, friendAmount: null, friendRefType: null, friendRefId: null },
      }),
      this.prisma.signupReferral.updateMany({
        where: { referrerRefType: refType, referrerRefId: refId },
        data: { referrerAppliedAt: null, referrerAmount: null, referrerRefType: null, referrerRefId: null },
      }),
    ]);
  }

  private async offer(
    db: Db,
    customerId: string,
    kind: ChargeKind,
    lines: readonly PricedLine[],
    gross: number,
  ): Promise<{ friend: { id: string; amount: number } | null; referrer: { id: string; amount: number } | null }> {
    const none = { friend: null, referrer: null };
    const settings = await this.settings();
    if (!settings.active || gross < 1) {
      return none;
    }
    const welcome = scopeCovers(settings.friendScope, kind)
      ? await db.signupReferral.findFirst({ where: { refereeId: customerId, friendAppliedAt: null } })
      : null;
    const reward =
      scopeCovers(settings.referrerScope, kind) && settings.referrerAmount > 0
        ? await db.signupReferral.findFirst({
            where: { referrerId: customerId, friendAppliedAt: { not: null }, referrerAppliedAt: null },
            orderBy: { friendAppliedAt: 'asc' },
          })
        : null;
    let friend = 0;
    if (welcome) {
      const rates = await db.referralRate.findMany({
        where: { active: true, productId: { in: lines.map((line) => line.productId) } },
      });
      friend = friendDiscount(lines, new Map(rates.map((row) => [row.productId, row.perUnit])), settings.friendMax);
    }
    const split = splitDiscount(gross, friend, reward ? settings.referrerAmount : 0);
    return {
      friend: welcome && split.friend > 0 ? { id: welcome.id, amount: split.friend } : null,
      referrer: reward && split.referrer > 0 ? { id: reward.id, amount: split.referrer } : null,
    };
  }

  /** Marks one side used. Only one charge can win it, even when two arrive at once. */
  private async claim(db: Db, side: Side, id: string, amount: number, refType: string, refId: string): Promise<boolean> {
    const now = new Date();
    const result =
      side === 'friend'
        ? await db.signupReferral.updateMany({
            where: { id, friendAppliedAt: null },
            data: { friendAppliedAt: now, friendAmount: amount, friendRefType: refType, friendRefId: refId },
          })
        : await db.signupReferral.updateMany({
            where: { id, referrerAppliedAt: null, friendAppliedAt: { not: null } },
            data: { referrerAppliedAt: now, referrerAmount: amount, referrerRefType: refType, referrerRefId: refId },
          });
    return result.count === 1;
  }

  private async releaseOne(side: Side, id: string): Promise<void> {
    await this.prisma.signupReferral.update({
      where: { id },
      data:
        side === 'friend'
          ? { friendAppliedAt: null, friendAmount: null, friendRefType: null, friendRefId: null }
          : { referrerAppliedAt: null, referrerAmount: null, referrerRefType: null, referrerRefId: null },
    });
  }

  private async freeCode(db: Db): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = newReferralCode();
      if (!(await db.customer.findUnique({ where: { referralCode: code }, select: { id: true } }))) {
        return code;
      }
    }
    throw new BadRequestException('A referral code could not be created');
  }
}

function paisa(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_PAISA ? value : fallback;
}

function isUnique(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
