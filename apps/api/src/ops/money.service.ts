import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { asDay, dayStart } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { PAYMENTS } from '../providers/tokens.js';
import type { GatewayName, PaymentGatewaySet } from '../providers/payment-gateway.js';
import { balanceFloor } from '../wallet/rules.js';
import { ledgerLines, runningBalances, type LedgerLine } from './ledger-lines.js';
import { csvOf, staffNames } from './people.js';
import { matchSettlement, parseSettlement, settlementStatus, type SettlementHit, type SettlementStatus } from './rules.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const LOW_BALANCE_PAISA = 20_000;
const GATEWAYS = ['jazzcash', 'easypaisa', 'card'] as const;
const REWARD_TYPES = ['PROMO', 'REFERRAL', 'CASHBACK', 'LOYALTY', 'CREDIT', 'REFUND'] as const;

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const settlementSchema = z.object({
  csv: z.string().trim().min(1).max(2_000_000),
  gateway: z.enum(GATEWAYS).optional(),
  date: dateField.optional(),
});

export type ApprovalCard = {
  id: string;
  kind: string;
  walletId: string;
  customer: string;
  amount: number;
  reason: string;
  requestedBy: string;
  role: string;
  at: string;
  mine: boolean;
};

export type ConsoleView = {
  balance: number;
  topUps: { total: number; methods: { method: string; amount: number }[] };
  belowMinimum: number;
  autoPaused: number;
  approvals: ApprovalCard[];
  flagged: { id: string; customer: string; reason: string; at: string }[];
  activity: (LedgerLine & { customer: string })[];
};

export type LedgerView = {
  id: string;
  customerId: string;
  name: string;
  balance: number;
  minimum: number;
  status: string;
  autoTopUp: { amount: number | null; below: number | null } | null;
  stats: { toppedUp: number; spent: number; credits: number };
  entries: (LedgerLine & { balance: number })[];
};

export type ReconciliationView = {
  date: string;
  ledger: number;
  settled: number;
  unmatched: number;
  pending: number;
  providers: { provider: string; count: number; ledger: number; settled: number | null; fees: number | null; unmatched: number; status: SettlementStatus }[];
  open: { id: string; topUpId: string | null; reference: string; provider: string; customer: string | null; amount: number; seen: 'LEDGER' | 'FILE' | 'AMOUNT' | 'PENDING' }[];
};

@Injectable()
export class MoneyService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PAYMENTS) private readonly payments: PaymentGatewaySet,
  ) {}

  async console(actorId: string, now = new Date()): Promise<ConsoleView> {
    const since = dayStart(businessDateIso(now));
    const [total, topUps, below, paused, approvals, flagged, activity] = await Promise.all([
      this.prisma.wallet.aggregate({ where: { status: { not: 'CLOSED' } }, _sum: { balance: true } }),
      this.topUpsSince(since),
      this.belowMinimum(),
      this.autoPaused(),
      this.approvals(actorId),
      this.prisma.rewardReview.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: { customer: { select: { name: true } } },
      }),
      this.activity(),
    ]);
    return {
      balance: total._sum.balance ?? 0,
      topUps,
      belowMinimum: below,
      autoPaused: paused,
      approvals,
      flagged: flagged.map((row) => ({ id: row.id, customer: row.customer.name, reason: row.reason, at: row.createdAt.toISOString() })),
      activity,
    };
  }

  async ledger(walletId: string, now = new Date()): Promise<LedgerView> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { id: walletId },
      include: {
        customer: { select: { name: true, addresses: { select: { zone: { select: { minBalance: true } } } } } },
        entries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 200 },
      },
    });
    if (!wallet) {
      throw new NotFoundException('Not found');
    }
    const recent = { walletId, createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } };
    const [toppedUp, spent, credits, lines] = await Promise.all([
      this.sum({ ...recent, type: 'TOPUP' }),
      this.sum({ ...recent, type: 'DELIVERY_CHARGE' }),
      this.sum({ ...recent, type: { in: [...REWARD_TYPES] } }),
      ledgerLines(this.prisma, wallet.entries),
    ]);
    const after = runningBalances(wallet.entries, wallet.balance);
    return {
      id: wallet.id,
      customerId: wallet.customerId,
      name: wallet.customer.name,
      balance: wallet.balance,
      minimum: balanceFloor({ minBalance: wallet.minBalance, zoneMinBalance: zoneMinimum(wallet.customer.addresses), creditLimit: wallet.creditLimit }),
      status: wallet.status,
      autoTopUp: wallet.autoTopUp ? { amount: wallet.autoTopUpAmount, below: wallet.autoTopUpBelow } : null,
      stats: { toppedUp, spent: Math.abs(spent), credits },
      entries: lines.map((line, index) => ({ ...line, balance: after[index] ?? 0 })),
    };
  }

  /** Every entry, oldest first, with the balance after it. Amounts are in paisa. */
  async statement(walletId: string): Promise<{ csv: string }> {
    const wallet = await this.prisma.wallet.findUnique({
      where: { id: walletId },
      include: { entries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } },
    });
    if (!wallet) {
      throw new NotFoundException('Not found');
    }
    const lines = await ledgerLines(this.prisma, wallet.entries);
    const after = runningBalances(wallet.entries, wallet.balance);
    const rows = lines.map((line, index) => [line.at, line.kind, line.detail, line.reference, line.amount, after[index] ?? 0]);
    return { csv: csvOf([['date', 'entry', 'detail', 'reference', 'amount_paisa', 'balance_paisa'], ...rows.reverse()]) };
  }

  async reconciliation(date: string | undefined, now = new Date()): Promise<ReconciliationView> {
    const day = date === undefined ? businessDateIso(now) : parseBody(dateField, date);
    const range = { gte: dayStart(day), lt: new Date(dayStart(day).getTime() + DAY_MS) };
    const [topUps, settlements, cash, handovers] = await Promise.all([
      this.prisma.topUp.findMany({
        where: { createdAt: range, status: { in: ['CONFIRMED', 'PENDING'] } },
        include: { wallet: { select: { customer: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.gatewaySettlement.findMany({ where: { settledAt: range } }),
      this.prisma.ledgerEntry.aggregate({
        where: { createdAt: range, type: 'TOPUP', idempotencyKey: { startsWith: 'rider-cash:' } },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.reconciliationDay.findMany({ where: { date: asDay(day) }, select: { closedAt: true } }),
    ]);
    const confirmed = topUps.filter((row) => row.status === 'CONFIRMED');
    const refs = confirmed.flatMap((row) => row.gatewayRef ?? []);
    const known = await this.prisma.gatewaySettlement.findMany({ where: { gatewayRef: { in: refs } } });
    const settledBy = new Map([...known, ...settlements].map((row) => [`${row.gateway}:${row.gatewayRef}`, row]));
    const open: ReconciliationView['open'] = [];
    const providers: ReconciliationView['providers'] = GATEWAYS.map((gateway) => {
      const own = confirmed.filter((row) => row.gateway === gateway);
      const file = settlements.filter((row) => row.gateway === gateway);
      const paired = own.map((topUp) => ({ topUp, line: settledBy.get(`${gateway}:${topUp.gatewayRef ?? ''}`) }));
      const imported = file.length > 0 || paired.some((pair) => pair.line);
      const problems: ReconciliationView['open'] = [];
      if (imported) {
        for (const { topUp, line } of paired) {
          if (!line || line.amount !== topUp.amount) {
            problems.push({
              id: topUp.id,
              topUpId: topUp.id,
              reference: topUp.gatewayRef ?? topUp.id,
              provider: gateway,
              customer: topUp.wallet.customer.name,
              amount: topUp.amount,
              seen: line ? 'AMOUNT' : 'LEDGER',
            });
          }
        }
        for (const line of file.filter((row) => !row.matched && !own.some((topUp) => topUp.gatewayRef === row.gatewayRef))) {
          problems.push({ id: line.id, topUpId: null, reference: line.gatewayRef, provider: gateway, customer: null, amount: line.amount, seen: 'FILE' });
        }
      }
      open.push(...problems);
      const lines = new Map([...file, ...paired.flatMap((pair) => pair.line ?? [])].map((row) => [row.id, row]));
      const ledger = own.reduce((sum, row) => sum + row.amount, 0);
      return {
        provider: gateway,
        count: own.length,
        ledger,
        settled: imported ? [...lines.values()].reduce((sum, row) => sum + row.amount, 0) : null,
        fees: imported ? [...lines.values()].reduce((sum, row) => sum + row.fee, 0) : null,
        unmatched: problems.length,
        status: settlementStatus({ count: own.length, imported, unmatched: problems.length }),
      };
    });
    const cashTotal = cash._sum.amount ?? 0;
    const handed = handovers.length > 0 && handovers.every((row) => row.closedAt !== null);
    providers.push({
      provider: 'cash',
      count: cash._count,
      ledger: cashTotal,
      settled: handed ? cashTotal : null,
      fees: null,
      unmatched: 0,
      status: cash._count === 0 ? 'NONE' : handed ? 'HANDED_OVER' : 'WITH_RIDERS',
    });
    const bank = confirmed.filter((row) => row.gateway === 'bank');
    if (bank.length > 0) {
      const amount = bank.reduce((sum, row) => sum + row.amount, 0);
      providers.push({ provider: 'bank', count: bank.length, ledger: amount, settled: amount, fees: null, unmatched: 0, status: 'MATCHED' });
    }
    const pending = topUps.filter((row) => row.status === 'PENDING' && row.gateway !== 'bank');
    const unmatched = open.length;
    open.push(
      ...pending.map((row) => ({
        id: row.id,
        topUpId: row.id,
        reference: row.reference ?? row.gatewayRef ?? row.id.slice(-8).toUpperCase(),
        provider: row.gateway,
        customer: row.wallet.customer.name,
        amount: row.amount,
        seen: 'PENDING' as const,
      })),
    );
    return {
      date: day,
      ledger: providers.reduce((sum, row) => sum + row.ledger, 0),
      settled: providers.reduce((sum, row) => sum + (row.settled ?? 0), 0),
      unmatched,
      pending: pending.length,
      providers,
      open,
    };
  }

  /** Compare a provider's file with the ledger and keep its lines. No wallet is changed. */
  async settle(body: unknown, now = new Date()): Promise<{ errors: string[]; hits: SettlementHit[]; saved: number }> {
    const input = parseBody(settlementSchema, body);
    const parsed = parseSettlement(input.csv);
    if (parsed.lines.length === 0) {
      throw new BadRequestException(parsed.errors[0] ?? 'The file needs gatewayRef and amount columns');
    }
    const day = input.date ?? businessDateIso(now);
    const start = dayStart(day);
    const topUps = await this.prisma.topUp.findMany({
      where: {
        OR: [
          { gatewayRef: { in: parsed.lines.map((line) => line.ref) } },
          ...(input.gateway ? [{ gateway: input.gateway, createdAt: { gte: start, lt: new Date(start.getTime() + DAY_MS) } }] : []),
        ],
      },
      select: { id: true, gateway: true, gatewayRef: true, amount: true, status: true },
    });
    const hits = matchSettlement(parsed.lines, topUps);
    const byRef = new Map(topUps.map((row) => [row.gatewayRef, row]));
    let saved = 0;
    for (const line of parsed.lines) {
      const topUp = byRef.get(line.ref);
      const gateway = input.gateway ?? topUp?.gateway;
      if (!gateway) {
        parsed.errors.push(`${line.ref}: choose the provider this file came from`);
        continue;
      }
      const matched = topUp?.amount === line.amount && topUp.status === 'CONFIRMED' && topUp.gateway === gateway;
      const data = { amount: line.amount, fee: line.fee, matched, settledAt: start, raw: { ref: line.ref, amount: line.amount, fee: line.fee } as Prisma.InputJsonValue };
      await this.prisma.gatewaySettlement.upsert({
        where: { gateway_gatewayRef: { gateway, gatewayRef: line.ref } },
        create: { gateway, gatewayRef: line.ref, ...data },
        update: data,
      });
      saved += 1;
    }
    return { errors: parsed.errors, hits, saved };
  }

  /** Ask the provider about one top-up. A pending one is settled by the 15-minute job, not here. */
  async checkTopUp(id: string): Promise<{ id: string; result: 'PAID' | 'AMOUNT' | 'FAILED' | 'PENDING' }> {
    const topUp = await this.prisma.topUp.findUnique({ where: { id } });
    const gateway = GATEWAYS.find((name) => name === topUp?.gateway);
    if (!topUp || !gateway) {
      throw new NotFoundException('Not found');
    }
    try {
      const inquiry = await this.payments.gateway(gateway satisfies GatewayName).inquire({ topUpId: topUp.id, amount: topUp.amount });
      if (inquiry.failed) {
        return { id, result: 'FAILED' };
      }
      if (!inquiry.paid) {
        return { id, result: 'PENDING' };
      }
      return { id, result: inquiry.amount === topUp.amount ? 'PAID' : 'AMOUNT' };
    } catch {
      throw new BadRequestException('The provider did not answer');
    }
  }

  private async approvals(actorId: string): Promise<ApprovalCard[]> {
    const rows = await this.prisma.approval.findMany({
      where: { status: 'PENDING', amount: { not: null }, walletId: { not: null } },
      orderBy: { createdAt: 'asc' },
      take: 50,
      include: { wallet: { select: { customer: { select: { name: true } } } } },
    });
    const staff = await staffNames(this.prisma, rows.map((row) => row.requestedBy));
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      walletId: row.walletId ?? '',
      customer: row.wallet?.customer.name ?? '',
      amount: row.amount ?? 0,
      reason: row.reason,
      requestedBy: staff.get(row.requestedBy)?.name ?? '',
      role: staff.get(row.requestedBy)?.role ?? '',
      at: row.createdAt.toISOString(),
      mine: row.requestedBy === actorId,
    }));
  }

  private async activity(): Promise<(LedgerLine & { customer: string })[]> {
    const entries = await this.prisma.ledgerEntry.findMany({
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: { wallet: { select: { customer: { select: { name: true } } } } },
    });
    const lines = await ledgerLines(this.prisma, entries);
    return lines.map((line, index) => ({ ...line, customer: entries[index]?.wallet.customer.name ?? '' }));
  }

  private async topUpsSince(since: Date): Promise<ConsoleView['topUps']> {
    const entries = await this.prisma.ledgerEntry.findMany({ where: { type: 'TOPUP', createdAt: { gte: since } } });
    const lines = await ledgerLines(this.prisma, entries);
    const methods = new Map<string, number>();
    for (const line of lines) {
      const method = line.kind === 'TOPUP_CASH' ? 'cash' : line.kind === 'TOPUP_BANK' ? 'bank' : (line.method ?? 'other');
      methods.set(method, (methods.get(method) ?? 0) + line.amount);
    }
    return {
      total: lines.reduce((sum, line) => sum + line.amount, 0),
      methods: [...methods].map(([method, amount]) => ({ method, amount })).sort((left, right) => right.amount - left.amount),
    };
  }

  private async belowMinimum(): Promise<number> {
    const [setting, wallets] = await Promise.all([
      this.prisma.setting.findUnique({ where: { key: 'wallet.lowBalancePaisa' } }),
      this.prisma.wallet.findMany({
        where: { status: 'ACTIVE', customer: { status: 'ACTIVE', billingMode: 'WALLET' } },
        select: { balance: true, minBalance: true, customer: { select: { addresses: { select: { zone: { select: { minBalance: true } } } } } } },
      }),
    ]);
    const line = typeof setting?.value === 'number' ? setting.value : LOW_BALANCE_PAISA;
    return wallets.filter((row) => row.balance < Math.max(line, row.minBalance, zoneMinimum(row.customer.addresses))).length;
  }

  /** Customers whose latest change was the wallet pausing a plan. */
  private async autoPaused(): Promise<number> {
    const rows = await this.prisma.subscription.findMany({
      where: { status: 'PAUSED' },
      select: { customerId: true, changes: { orderBy: { createdAt: 'desc' }, take: 1, select: { source: true } } },
    });
    return new Set(rows.filter((row) => row.changes[0]?.source === 'WALLET').map((row) => row.customerId)).size;
  }

  private async sum(where: Prisma.LedgerEntryWhereInput): Promise<number> {
    const row = await this.prisma.ledgerEntry.aggregate({ where, _sum: { amount: true } });
    return row._sum.amount ?? 0;
  }
}

function zoneMinimum(addresses: readonly { zone: { minBalance: number } }[]): number {
  return addresses.reduce((highest, row) => Math.max(highest, row.zone.minBalance), 0);
}

