import type { Prisma, PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { segmentWhere } from './rules.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** One line of a segment. A customer has to match every line. */
const ruleSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal('status'), value: z.enum(['ACTIVE', 'PAUSED', 'INACTIVE']) }),
  z.object({ field: z.literal('pausedDays'), value: z.number().int().min(1).max(365) }),
  z.object({ field: z.literal('wallet'), value: z.number().int().min(0).max(100_000_000) }),
  z.object({ field: z.literal('zone'), value: z.string().trim().min(1).max(60) }),
  z.object({ field: z.literal('slot'), value: z.enum(['MORNING', 'EVENING']) }),
  z.object({ field: z.literal('app'), value: z.enum(['NONE', 'SIGNED_IN']) }),
  z.object({ field: z.literal('spend'), value: z.number().int().min(1).max(100_000_000) }),
  z.object({ field: z.literal('language'), value: z.enum(['EN', 'UR']) }),
]);

export const segmentRulesSchema = z.array(ruleSchema).min(1).max(8);
export type SegmentRule = z.infer<typeof ruleSchema>;

/** Read what is stored. An older segment holds a status and a language instead of lines. */
export function readRules(stored: unknown): SegmentRule[] {
  if (typeof stored !== 'object' || stored === null) {
    return [];
  }
  if ('rules' in stored) {
    const parsed = segmentRulesSchema.safeParse(stored.rules);
    return parsed.success ? parsed.data : [];
  }
  const old = stored as { status?: unknown; language?: unknown };
  const lines: unknown[] = [
    ...(old.status === undefined ? [] : [{ field: 'status', value: old.status }]),
    ...(old.language === undefined ? [] : [{ field: 'language', value: old.language }]),
  ];
  const parsed = segmentRulesSchema.safeParse(lines);
  return parsed.success ? parsed.data : [];
}

/** The database filter for one line. Spend needs a sum, so it is resolved to ids first. */
export function ruleWhere(rule: Exclude<SegmentRule, { field: 'spend' }>, now: Date): Prisma.CustomerWhereInput {
  switch (rule.field) {
    case 'status':
      return segmentWhere({ status: rule.value });
    case 'language':
      return { language: rule.value };
    case 'pausedDays': {
      const since = new Date(now.getTime() - rule.value * DAY_MS);
      return { subscriptions: { some: { status: 'PAUSED', createdAt: { lte: since }, changes: { none: { createdAt: { gt: since } } } } } };
    }
    case 'wallet':
      return { wallet: { is: { balance: { lt: rule.value } } } };
    case 'zone':
      return { subscriptions: { some: { status: { not: 'CANCELLED' }, address: { zoneId: rule.value } } } };
    case 'slot':
      return { subscriptions: { some: { status: { not: 'CANCELLED' }, slot: rule.value } } };
    case 'app':
      return rule.value === 'NONE' ? { sessions: { none: {} } } : { sessions: { some: {} } };
  }
}

/** Everyone who matches. No readable line matches nobody, so a broken segment cannot message everyone. */
export async function segmentFilter(prisma: PrismaClient, stored: unknown, now = new Date()): Promise<Prisma.CustomerWhereInput> {
  const rules = readRules(stored);
  if (rules.length === 0) {
    return { id: { in: [] } };
  }
  const parts: Prisma.CustomerWhereInput[] = [{ status: { not: 'INACTIVE' } }];
  for (const rule of rules) {
    if (rule.field === 'spend') {
      parts.push({ id: { in: await spentOver(prisma, rule.value, now) } });
    } else {
      parts.push(ruleWhere(rule, now));
    }
  }
  const wantsInactive = rules.some((rule) => rule.field === 'status' && rule.value === 'INACTIVE');
  return { AND: wantsInactive ? parts.slice(1) : parts };
}

async function spentOver(prisma: PrismaClient, paisa: number, now: Date): Promise<string[]> {
  const monthStart = new Date(`${businessDateIso(now).slice(0, 7)}-01T00:00:00+05:00`);
  const sums = await prisma.ledgerEntry.groupBy({
    by: ['walletId'],
    where: { type: { in: ['DELIVERY_CHARGE', 'ORDER_CHARGE'] }, createdAt: { gte: monthStart } },
    _sum: { amount: true },
  });
  const walletIds = sums.filter((row) => -(row._sum.amount ?? 0) > paisa).map((row) => row.walletId);
  const wallets = await prisma.wallet.findMany({ where: { id: { in: walletIds } }, select: { customerId: true } });
  return wallets.map((wallet) => wallet.customerId);
}
