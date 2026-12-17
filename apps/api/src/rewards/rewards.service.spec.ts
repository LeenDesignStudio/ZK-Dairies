import { PrismaClient } from '@zk/db';
import { describe, expect, it } from 'vitest';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { RewardsService, promoCredit } from './rewards.service.js';

type Customer = { id: string; phone: string };
type Promo = {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  amount: number;
  minTopUp: number;
  perUserLimit: number;
  totalLimit: number | null;
  firstTopUpOnly: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  active: boolean;
};
type Redemption = { id: string; promoId: string; customerId: string; topUpId: string | null; createdAt: Date };
type TopUp = { id: string; walletId: string; amount: number; status: string; promoCode: string | null };
type Entry = { id: string; walletId: string; type: string; amount: number; idempotencyKey: string; createdAt: Date };
type Review = {
  id: string;
  customerId: string;
  kind: string;
  amount: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  refType: string;
  refId: string;
  idempotencyKey: string;
  decidedBy: string | null;
  createdAt: Date;
  decidedAt: Date | null;
};
type Referral = { id: string; code: string; referrerId: string; refereeId: string | null; rewardedAt: Date | null };
type Token = { customerId: string | null; token: string; deviceId: string | null };
type Refund = { walletId: string; createdAt: Date };
type Delivery = { customerId: string; status: string; qty: number };
type Rule = { id: string; name: string; everyN: number; creditAmount: number; active: boolean };

function harness(): {
  service: RewardsService;
  customers: Customer[];
  promos: Promo[];
  redemptions: Redemption[];
  topUps: TopUp[];
  entries: Entry[];
  reviews: Review[];
  referrals: Referral[];
  tokens: Token[];
  refunds: Refund[];
  deliveries: Delivery[];
  settings: Map<string, number>;
} {
  const customers: Customer[] = [
    { id: 'cus_1', phone: '+923001110001' },
    { id: 'cus_2', phone: '+923001110002' },
    { id: 'cus_3', phone: '+923001110003' },
  ];
  const wallets = [
    { id: 'wal_1', customerId: 'cus_1' },
    { id: 'wal_2', customerId: 'cus_2' },
    { id: 'wal_3', customerId: 'cus_3' },
  ];
  const promos: Promo[] = [];
  const redemptions: Redemption[] = [];
  const topUps: TopUp[] = [];
  const entries: Entry[] = [];
  const reviews: Review[] = [];
  const referrals: Referral[] = [];
  const tokens: Token[] = [];
  const refunds: Refund[] = [];
  const deliveries: Delivery[] = [];
  const rules: Rule[] = [];
  const settings = new Map<string, number>();
  const customerOf = (id: string): Customer => customers.find((row) => row.id === id) ?? { id, phone: '' };

  const prisma = {
    customer: {
      findUnique: async (args: { where: { id: string } }) => customers.find((row) => row.id === args.where.id) ?? null,
    },
    wallet: {
      findUnique: async (args: { where: { customerId: string } }) =>
        wallets.find((row) => row.customerId === args.where.customerId) ?? null,
    },
    setting: {
      findUnique: async (args: { where: { key: string } }) => {
        const value = settings.get(args.where.key);
        return value === undefined ? null : { key: args.where.key, value };
      },
      upsert: async (args: { where: { key: string }; create: { value: number }; update: { value: number } }) => {
        settings.set(args.where.key, args.update.value);
        return { key: args.where.key, value: args.update.value };
      },
    },
    promoCode: {
      create: async (args: { data: Omit<Promo, 'id' | 'active'> & { active?: boolean } }) => {
        if (promos.some((row) => row.code === args.data.code)) {
          throw { code: 'P2002' };
        }
        const row: Promo = { id: `promo_${promos.length + 1}`, active: true, ...args.data };
        promos.push(row);
        return row;
      },
      findUnique: async (args: { where: { code?: string; id?: string } }) =>
        promos.find((row) => row.code === args.where.code || row.id === args.where.id) ?? null,
      findMany: async () => [...promos].sort((left, right) => left.code.localeCompare(right.code)),
      update: async (args: { where: { id: string }; data: { active: boolean } }) => {
        const row = promos.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing promo');
        }
        row.active = args.data.active;
        return row;
      },
    },
    promoRedemption: {
      create: async (args: { data: { promoId: string; customerId: string; topUpId: string } }) => {
        if (redemptions.some((row) => row.topUpId === args.data.topUpId)) {
          throw { code: 'P2002' };
        }
        const row: Redemption = { id: `red_${redemptions.length + 1}`, createdAt: new Date(), ...args.data };
        redemptions.push(row);
        return row;
      },
      findFirst: async (args: { where: { topUpId?: string; customerId?: string }; orderBy?: { createdAt: 'asc' | 'desc' } }) => {
        const found = redemptions.filter(
          (row) =>
            (args.where.topUpId === undefined || row.topUpId === args.where.topUpId) &&
            (args.where.customerId === undefined || row.customerId === args.where.customerId),
        );
        const newestFirst = args.orderBy?.createdAt !== 'asc';
        found.sort((left, right) =>
          newestFirst ? right.createdAt.getTime() - left.createdAt.getTime() : left.createdAt.getTime() - right.createdAt.getTime(),
        );
        return found[0] ?? null;
      },
      findMany: async (args: { where: { promoId: string } }) =>
        redemptions
          .filter((row) => row.promoId === args.where.promoId)
          .map((row) => ({ ...row, customer: customerOf(row.customerId) })),
      count: async (args: { where: { promoId: string; customerId?: string } }) =>
        redemptions.filter(
          (row) =>
            row.promoId === args.where.promoId &&
            (args.where.customerId === undefined || row.customerId === args.where.customerId),
        ).length,
    },
    topUp: {
      findUnique: async (args: { where: { id: string } }) => {
        const row = topUps.find((item) => item.id === args.where.id);
        if (!row) {
          return null;
        }
        const wallet = wallets.find((item) => item.id === row.walletId);
        return { ...row, wallet: { customerId: wallet?.customerId ?? '' }, walletId: row.walletId };
      },
      count: async (args: { where: { walletId: string; status: string } }) =>
        topUps.filter((row) => row.walletId === args.where.walletId && row.status === args.where.status).length,
    },
    ledgerEntry: {
      findUnique: async (args: { where: { idempotencyKey: string } }) =>
        entries.find((row) => row.idempotencyKey === args.where.idempotencyKey) ?? null,
      count: async (args: { where: { walletId: string; type: { in: string[] }; createdAt: { gt: Date } } }) =>
        entries.filter(
          (row) =>
            row.walletId === args.where.walletId &&
            args.where.type.in.includes(row.type) &&
            row.createdAt > args.where.createdAt.gt,
        ).length,
    },
    zone: { count: async (args: { where: { id: { in: string[] } } }) => args.where.id.in.filter((id) => id.startsWith('zone_')).length },
    address: {
      count: async (args: { where: { customerId: string; zoneId: { in: string[] } } }) =>
        args.where.customerId === 'cus_1' && args.where.zoneId.in.includes('zone_dha') ? 1 : 0,
    },
    rewardReview: {
      findUnique: async (args: { where: { idempotencyKey?: string; id?: string } }) =>
        reviews.find((row) => row.idempotencyKey === args.where.idempotencyKey || row.id === args.where.id) ?? null,
      findMany: async () =>
        reviews
          .filter((row) => row.status === 'PENDING')
          .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
          .map((row) => ({ ...row, customer: { name: row.customerId } })),
      count: async (args: { where: { customerId: string; status: string; createdAt: { gt: Date } } }) =>
        reviews.filter(
          (row) =>
            row.customerId === args.where.customerId &&
            row.status === args.where.status &&
            row.createdAt > args.where.createdAt.gt,
        ).length,
      create: async (args: { data: Omit<Review, 'id' | 'status' | 'decidedBy' | 'createdAt' | 'decidedAt'> }) => {
        if (reviews.some((row) => row.idempotencyKey === args.data.idempotencyKey)) {
          throw { code: 'P2002' };
        }
        const row: Review = {
          id: `rev_${reviews.length + 1}`,
          status: 'PENDING',
          decidedBy: null,
          createdAt: new Date(),
          decidedAt: null,
          ...args.data,
        };
        reviews.push(row);
        return row;
      },
      update: async (args: { where: { id: string }; data: Partial<Review> }) => {
        const row = reviews.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing review');
        }
        Object.assign(row, args.data);
        return row;
      },
    },
    referral: {
      findFirst: async (args: { where: { referrerId?: string; refereeId?: string | null; rewardedAt?: Date | null } }) =>
        referrals.find((row) => {
          if (args.where.referrerId !== undefined && row.referrerId !== args.where.referrerId) {
            return false;
          }
          if (args.where.refereeId !== undefined && row.refereeId !== args.where.refereeId) {
            return false;
          }
          if (args.where.rewardedAt === null && row.rewardedAt !== null) {
            return false;
          }
          return true;
        }) ?? null,
      findUnique: async (args: { where: { code?: string; id?: string } }) => {
        const row = referrals.find((item) => item.code === args.where.code || item.id === args.where.id);
        if (!row) {
          return null;
        }
        return {
          ...row,
          referrer: customerOf(row.referrerId),
          referee: row.refereeId ? customerOf(row.refereeId) : null,
        };
      },
      create: async (args: { data: { code: string; referrerId: string } }) => {
        if (referrals.some((row) => row.code === args.data.code)) {
          throw { code: 'P2002' };
        }
        const row: Referral = { id: `ref_${referrals.length + 1}`, refereeId: null, rewardedAt: null, ...args.data };
        referrals.push(row);
        return row;
      },
      updateMany: async (args: {
        where: { id: string; refereeId?: string | null; rewardedAt?: Date | null };
        data: { refereeId?: string; rewardedAt?: Date };
      }) => {
        const row = referrals.find((item) => item.id === args.where.id);
        if (!row) {
          return { count: 0 };
        }
        if (args.where.refereeId === null && row.refereeId !== null) {
          return { count: 0 };
        }
        if (args.where.rewardedAt === null && row.rewardedAt !== null) {
          return { count: 0 };
        }
        Object.assign(row, args.data);
        return { count: 1 };
      },
    },
    deviceToken: {
      findMany: async (args: { where: { customerId?: string; deviceId?: { in: string[] } } }) =>
        tokens.filter((row) => {
          if (args.where.customerId !== undefined && row.customerId !== args.where.customerId) {
            return false;
          }
          if (args.where.deviceId && !args.where.deviceId.in.includes(row.deviceId ?? '')) {
            return false;
          }
          return true;
        }),
    },
    refund: {
      findFirst: async (args: { where: { walletId: string; createdAt: { gt: Date } } }) =>
        refunds.find((row) => row.walletId === args.where.walletId && row.createdAt > args.where.createdAt.gt) ?? null,
    },
    delivery: {
      count: async (args: { where: { status: string; qty: { gt: number }; subscription: { customerId: string } } }) =>
        deliveries.filter(
          (row) =>
            row.customerId === args.where.subscription.customerId &&
            row.status === args.where.status &&
            row.qty > args.where.qty.gt,
        ).length,
    },
    loyaltyRule: {
      create: async (args: { data: { name: string; everyN: number; creditAmount: number } }) => {
        const row: Rule = { id: `rule_${rules.length + 1}`, active: true, ...args.data };
        rules.push(row);
        return row;
      },
      findMany: async (args: { where?: { active: boolean } }) => {
        const found = args.where ? rules.filter((row) => row.active === args.where?.active) : rules;
        return [...found].sort((left, right) => left.name.localeCompare(right.name));
      },
      findUnique: async (args: { where: { id: string } }) => rules.find((row) => row.id === args.where.id) ?? null,
      update: async (args: { where: { id: string }; data: { active: boolean } }) => {
        const row = rules.find((item) => item.id === args.where.id);
        if (!row) {
          throw new Error('missing rule');
        }
        row.active = args.data.active;
        return row;
      },
    },
  };
  const walletsApi = {
    grant: async (input: { customerId: string; amount: number; type: string; idempotencyKey: string }) => {
      const existing = entries.find((row) => row.idempotencyKey === input.idempotencyKey);
      if (existing) {
        return { id: existing.id, balance: 0 };
      }
      const wallet = wallets.find((row) => row.customerId === input.customerId);
      const entry: Entry = {
        id: `led_${entries.length + 1}`,
        walletId: wallet?.id ?? 'missing',
        type: input.type,
        amount: input.amount,
        idempotencyKey: input.idempotencyKey,
        createdAt: new Date(),
      };
      entries.push(entry);
      return { id: entry.id, balance: 0 };
    },
  };
  const service = new RewardsService(
    prisma as unknown as PrismaClient,
    walletsApi as unknown as WalletService,
    { customerId: async (header: string | undefined) => header ?? 'cus_1' } as unknown as CustomerAuthService,
  );
  return { service, customers, promos, redemptions, topUps, entries, reviews, referrals, tokens, refunds, deliveries, settings };
}

function confirmed(topUps: TopUp[], id: string, walletId: string, amount: number, promoCode: string | null): void {
  topUps.push({ id, walletId, amount, status: 'CONFIRMED', promoCode });
}

describe('rewards', () => {
  it('credits a percent or fixed promo once, and skips one that does not qualify', async () => {
    const { service, topUps, entries, redemptions } = harness();
    const percent = await service.createPromo({ code: 'milk10', kind: 'PERCENT', amount: 10, minTopUp: 10_000 });
    await expect(service.createPromo({ code: 'milk10', kind: 'FIXED', amount: 100 })).rejects.toThrow(
      'That promo code already exists',
    );
    await expect(service.createPromo({ code: 'too', kind: 'PERCENT', amount: 101 })).rejects.toThrow(
      'Percent must be between 1 and 100',
    );
    await expect(service.checkCode('cus_1', 'milk10', 5_000)).rejects.toThrow(
      'This top-up is below the minimum for that promo',
    );
    confirmed(topUps, 'top_1', 'wal_1', 50_000, 'MILK10');
    await service.onTopUp('top_1');
    await service.onTopUp('top_1');
    expect(entries).toEqual([
      expect.objectContaining({ type: 'PROMO', amount: 5_000, idempotencyKey: 'promo:top_1' }),
    ]);
    expect(redemptions).toHaveLength(1);

    const fixed = await service.createPromo({ code: 'save', kind: 'FIXED', amount: 2_500, perUserLimit: 1, totalLimit: 1 });
    confirmed(topUps, 'top_2', 'wal_1', 50_000, 'SAVE');
    await service.onTopUp('top_2');
    confirmed(topUps, 'top_3', 'wal_1', 50_000, 'SAVE');
    await service.onTopUp('top_3');
    confirmed(topUps, 'top_4', 'wal_2', 50_000, 'SAVE');
    await service.onTopUp('top_4');
    expect(entries.filter((row) => row.idempotencyKey.startsWith('promo:top_'))).toHaveLength(2);
    expect(entries.find((row) => row.idempotencyKey === 'promo:top_2')?.amount).toBe(2_500);

    await service.createPromo({
      code: 'first',
      kind: 'FIXED',
      amount: 100,
      firstTopUpOnly: true,
    });
    confirmed(topUps, 'top_5', 'wal_1', 50_000, 'FIRST');
    await service.onTopUp('top_5');
    expect(entries.some((row) => row.idempotencyKey === 'promo:top_5')).toBe(false);

    const ended = await service.createPromo({
      code: 'old',
      kind: 'FIXED',
      amount: 100,
      endsAt: new Date(Date.now() - 1_000).toISOString(),
    });
    confirmed(topUps, 'top_6', 'wal_2', 50_000, 'OLD');
    await service.onTopUp('top_6');
    expect(entries.some((row) => row.idempotencyKey === 'promo:top_6')).toBe(false);
    expect(percent.code).toBe('MILK10');
    expect(fixed.code).toBe('SAVE');
    expect(ended.active).toBe(true);
  });

  it('adds cashback on a confirmed top-up and does nothing when the percent is zero', async () => {
    const { service, topUps, entries } = harness();
    confirmed(topUps, 'top_1', 'wal_1', 50_000, null);
    await service.onTopUp('top_1');
    expect(entries).toHaveLength(0);
    await service.updateSettings({ cashbackPercent: 10 });
    await service.onTopUp('top_1');
    await service.onTopUp('top_1');
    expect(entries).toEqual([
      expect.objectContaining({ type: 'CASHBACK', amount: 5_000, idempotencyKey: 'cashback:top_1' }),
    ]);
    expect(await service.settings()).toMatchObject({ cashbackPercent: 10, referralPaisa: 0, velocityPerDay: 3 });
  });

  it('credits both sides after the referee’s first paid delivery and rejects a reused code', async () => {
    const { service, deliveries, entries, referrals } = harness();
    const issued = await service.issue('cus_1');
    expect(issued.code).toHaveLength(8);
    await expect(service.issue('cus_1')).resolves.toEqual(issued);
    await expect(service.claim('cus_1', { code: issued.code })).rejects.toThrow('You cannot use your own referral code');
    await expect(service.claim('cus_2', { code: issued.code })).resolves.toEqual({ status: 'LINKED' });
    await expect(service.claim('cus_3', { code: issued.code })).rejects.toThrow('That referral code has already been used');
    deliveries.push({ customerId: 'cus_2', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_1', 'cus_2');
    expect(entries).toHaveLength(0);
    await service.updateSettings({ referralPaisa: 5_000 });
    await service.onDelivery('del_1', 'cus_2');
    deliveries.push({ customerId: 'cus_2', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_2', 'cus_2');
    expect(entries).toEqual([
      expect.objectContaining({ type: 'REFERRAL', amount: 5_000, idempotencyKey: `referral:${referrals[0]?.id}:referrer` }),
      expect.objectContaining({ type: 'REFERRAL', amount: 5_000, idempotencyKey: `referral:${referrals[0]?.id}:referee` }),
    ]);
    expect(referrals[0]?.rewardedAt).not.toBeNull();
  });

  it('credits loyalty on every second delivered stop, once per milestone', async () => {
    const { service, deliveries, entries } = harness();
    const rule = await service.createRule({ name: 'Every two', everyN: 2, creditAmount: 1_000 });
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_1', 'cus_1');
    expect(entries).toHaveLength(0);
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_2', 'cus_1');
    await service.onDelivery('del_2', 'cus_1');
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 0 });
    await service.onDelivery('del_3', 'cus_1');
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 1 });
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_5', 'cus_1');
    expect(entries.map((row) => row.idempotencyKey)).toEqual([
      `loyalty:${rule.id}:cus_1:1`,
      `loyalty:${rule.id}:cus_1:2`,
    ]);
  });

  it('holds a shared device, a shared phone, a refund after a promo, and a fast run of rewards', async () => {
    const { service, customers, tokens, topUps, entries, reviews, redemptions, refunds, referrals, deliveries } = harness();
    tokens.push({ customerId: 'cus_2', token: 'push-a', deviceId: 'phone-1' });
    tokens.push({ customerId: 'cus_3', token: 'push-b', deviceId: 'phone-1' });
    await service.updateSettings({ referralPaisa: 5_000 });
    const code = (await service.issue('cus_1')).code;
    await service.claim('cus_2', { code });
    deliveries.push({ customerId: 'cus_2', status: 'DELIVERED', qty: 1 });
    await service.onDelivery('del_1', 'cus_2');
    expect(entries).toHaveLength(1);
    expect(entries[0]?.idempotencyKey).toBe(`referral:${referrals[0]?.id}:referrer`);
    expect(reviews.map((row) => row.reason)).toEqual(['This device is already used by another customer']);
    const reviewId = reviews[0]?.id ?? '';
    await expect(service.decide(reviewId, { decision: 'approve' }, 'staff_1')).resolves.toEqual({ status: 'APPROVED' });
    await expect(service.decide(reviewId, { decision: 'approve' }, 'staff_1')).resolves.toEqual({ status: 'APPROVED' });
    expect(entries.filter((row) => row.idempotencyKey.endsWith(':referee'))).toHaveLength(1);

    customers[2] = { id: 'cus_3', phone: '+923001110001' };
    const shared = (await service.issue('cus_3')).code;
    await service.claim('cus_1', { code: shared });
    deliveries.push({ customerId: 'cus_1', status: 'DELIVERED', qty: 1 });
    const before = entries.length;
    await service.onDelivery('del_shared', 'cus_1');
    expect(entries).toHaveLength(before);
    expect(reviews.some((row) => row.reason === 'This phone is already used by another customer')).toBe(true);

    await service.createPromo({ code: 'back', kind: 'FIXED', amount: 400, perUserLimit: 5 });
    confirmed(topUps, 'top_refund', 'wal_2', 20_000, 'BACK');
    tokens.length = 0;
    await service.onTopUp('top_refund');
    const redemption = redemptions.find((row) => row.topUpId === 'top_refund');
    refunds.push({ walletId: 'wal_2', createdAt: new Date((redemption?.createdAt.getTime() ?? 0) + 1_000) });
    confirmed(topUps, 'top_next', 'wal_2', 20_000, 'BACK');
    await service.onTopUp('top_next');
    expect(entries.some((row) => row.idempotencyKey === 'promo:top_next')).toBe(false);
    expect(reviews.some((row) => row.reason === 'A refund followed a promo')).toBe(true);
    const held = reviews.find((row) => row.reason === 'A refund followed a promo');
    await expect(service.decide(held?.id ?? '', { decision: 'reject' }, 'staff_1')).resolves.toEqual({ status: 'REJECTED' });
    expect(entries.some((row) => row.idempotencyKey === 'promo:top_next')).toBe(false);
    expect((await service.listReviews()).some((row) => row.status === 'PENDING')).toBe(true);
  });

  it('holds the fourth reward in a day instead of crediting it', async () => {
    const { service, topUps, entries, reviews } = harness();
    await service.updateSettings({ cashbackPercent: 50 });
    for (const id of ['top_a', 'top_b', 'top_c', 'top_d']) {
      confirmed(topUps, id, 'wal_1', 1_000, null);
      await service.onTopUp(id);
    }
    expect(entries.filter((row) => row.type === 'CASHBACK')).toHaveLength(3);
    expect(reviews.map((row) => row.reason)).toEqual(['Too many rewards in one day']);
    expect(await service.listReviews()).toEqual([
      expect.objectContaining({ customerId: 'cus_1', amount: 500, status: 'PENDING' }),
    ]);
  });

  it('caps a percent promo at its maximum credit', async () => {
    const { service, topUps, entries } = harness();
    await service.createPromo({ code: 'winter15', kind: 'PERCENT', amount: 15, maxCredit: 50_000 });
    confirmed(topUps, 'top_big', 'wal_1', 1_000_000, 'WINTER15');
    await service.onTopUp('top_big');
    expect(entries[0]?.amount).toBe(50_000);
    expect(promoCredit({ kind: 'PERCENT', amount: 15, maxCredit: 50_000 }, 100_000)).toBe(15_000);
    expect(promoCredit({ kind: 'FIXED', amount: 80_000, maxCredit: 50_000 }, 100_000)).toBe(50_000);
  });

  it('keeps a zone promo to customers with an address in that zone', async () => {
    const { service, topUps, entries } = harness();
    await service.createPromo({ code: 'dha50', kind: 'FIXED', amount: 5_000, zoneIds: ['zone_dha'] });
    await expect(service.createPromo({ code: 'nowhere', kind: 'FIXED', amount: 5_000, zoneIds: ['gone'] })).rejects.toThrow('Choose a zone from the list');
    await expect(service.checkCode('cus_2', 'dha50', 20_000)).rejects.toThrow('This promo is not for your area');
    await expect(service.checkCode('cus_1', 'dha50', 20_000)).resolves.toBe('DHA50');
    confirmed(topUps, 'top_out', 'wal_2', 20_000, 'DHA50');
    await service.onTopUp('top_out');
    expect(entries).toHaveLength(0);
  });

  it('closes a flagged refund without posting money', async () => {
    const { service, reviews, entries } = harness();
    reviews.push({
      id: 'rev_flag', customerId: 'cus_1', kind: 'REFUND', amount: 0, reason: 'A refund followed a promo', status: 'PENDING',
      refType: 'Approval', refId: 'apr_1', idempotencyKey: 'refund-promo:apr_1', decidedBy: null, createdAt: new Date(), decidedAt: null,
    });
    await expect(service.decide('rev_flag', { decision: 'approve' }, 'staff_1')).resolves.toEqual({ status: 'APPROVED' });
    expect(entries).toHaveLength(0);
  });
});
