import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { asDay, dayIso, resumeFrom, spanDays } from '../me/rules.js';
import { parseBody } from '../parse.js';
import { addIsoDays } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { earliestChangeDate } from '../whatsapp/cutoff.js';

const MAX_PAUSE_DAYS = 60;
const TIMELINE_ROWS = 20;
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const editSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    language: z.enum(['EN', 'UR']),
    whatsappOptIn: z.boolean(),
    address: z.object({ id: z.string().min(1), text: z.string().trim().min(3).max(200), instructions: z.string().trim().max(300) }),
  })
  .partial();
const pauseSchema = z.object({ from: dateField, to: dateField });

export type TimelineEvent = {
  at: string;
  kind: 'DELIVERED' | 'FAILED' | 'TOPUP' | 'REFERRAL' | 'TICKET' | 'ORDER' | 'PAUSED' | 'RESUMED' | 'JOINED';
  amount: number | null;
  qty: number | null;
  unit: string | null;
  method: string | null;
  promo: string | null;
  text: string | null;
  proof: string | null;
  stars: number | null;
  number: number | null;
  status: string | null;
  source: string | null;
};

export type Customer360 = {
  id: string;
  name: string;
  phone: string;
  language: string;
  zone: string | null;
  since: string;
  wallet: { id: string; balance: number } | null;
  spend: number;
  delivered: number;
  missed: number;
  rating: number | null;
  app: { active: boolean; lastOpen: string | null };
  conversationId: string | null;
  plans: { id: string; product: string; unit: string; qty: number; slot: string; status: string; pausedUntil: string | null; label: string; place: string; zone: string }[];
  addresses: { id: string; label: string; text: string; instructions: string; lat: number; lng: number; zone: string }[];
  invoice: { number: number; from: string; to: string; status: string } | null;
  whatsappOptIn: boolean;
  pausable: string;
  timeline: TimelineEvent[];
};

@Injectable()
export class CustomerDeskService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ScheduleService) private readonly schedules: ScheduleService,
  ) {}

  async view(id: string, now = new Date()): Promise<Customer360> {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        wallet: { select: { id: true, balance: true } },
        addresses: { include: { zone: { select: { name: true } } }, orderBy: { isDefault: 'desc' } },
        subscriptions: {
          where: { status: { not: 'CANCELLED' } },
          include: { product: true, address: { include: { zone: { select: { name: true } } } }, pauses: true },
          orderBy: { createdAt: 'asc' },
        },
        sessions: { orderBy: { createdAt: 'desc' }, take: 1 },
        conversations: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true } },
        ratings: { select: { stars: true } },
        invoices: { where: { status: { in: ['ISSUED', 'PAID'] } }, orderBy: { periodEnd: 'desc' }, take: 1 },
      },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const today = businessDateIso(now);
    const [counts, spend, timeline, pausable] = await Promise.all([
      this.prisma.delivery.groupBy({ by: ['status'], where: { subscription: { customerId: id } }, _count: true }),
      this.spend(id, customer.wallet?.id ?? null),
      this.timeline(id, customer.createdAt),
      this.firstOpenDay(now),
    ]);
    const count = (status: string): number => counts.find((row) => row.status === status)?._count ?? 0;
    const session = customer.sessions[0];
    const invoice = customer.invoices[0];
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      language: customer.language,
      zone: customer.addresses[0]?.zone.name ?? null,
      since: businessDateIso(customer.createdAt),
      wallet: customer.wallet,
      spend,
      delivered: count('DELIVERED'),
      missed: count('MISSED') + count('FAILED'),
      rating: customer.ratings.length === 0 ? null : Math.round((customer.ratings.reduce((sum, row) => sum + row.stars, 0) / customer.ratings.length) * 10) / 10,
      app: {
        active: session !== undefined && session.revokedAt === null && session.expiresAt > now,
        lastOpen: session?.createdAt.toISOString() ?? null,
      },
      conversationId: customer.conversations[0]?.id ?? null,
      plans: customer.subscriptions.map((plan) => {
        const pause = plan.pauses.find((row) => dayIso(row.fromDate) <= today && dayIso(row.toDate) >= today);
        return {
          id: plan.id,
          product: plan.product.name,
          unit: plan.product.unit,
          qty: plan.qtyPerDay,
          slot: plan.slot,
          status: pause ? 'PAUSED' : plan.status,
          pausedUntil: pause ? dayIso(pause.toDate) : null,
          label: plan.address.label,
          place: plan.address.text,
          zone: plan.address.zone.name,
        };
      }),
      addresses: customer.addresses.map((address) => ({
        id: address.id,
        label: address.label,
        text: address.text,
        instructions: address.instructions ?? '',
        lat: Number(address.lat),
        lng: Number(address.lng),
        zone: address.zone.name,
      })),
      invoice: invoice ? { number: invoice.number, from: dayIso(invoice.periodStart), to: dayIso(invoice.periodEnd), status: invoice.status } : null,
      whatsappOptIn: customer.whatsappOptIn,
      pausable,
      timeline,
    };
  }

  async edit(id: string, body: unknown): Promise<{ id: string }> {
    const { address, ...input } = parseBody(editSchema, body);
    await this.requireCustomer(id);
    if (address) {
      const changed = await this.prisma.address.updateMany({
        where: { id: address.id, customerId: id },
        data: { text: address.text, instructions: address.instructions.length > 0 ? address.instructions : null },
      });
      if (changed.count === 0) {
        throw new NotFoundException('Not found');
      }
    }
    return this.prisma.customer.update({ where: { id }, data: input, select: { id: true } });
  }

  /** Pause every running plan for a range of days, the same way the customer app does. */
  async pause(id: string, body: unknown, now = new Date()): Promise<{ plans: number }> {
    const input = parseBody(pauseSchema, body);
    await this.requireCustomer(id);
    const first = await this.firstOpenDay(now);
    if (input.from < first) {
      throw new BadRequestException(`The first day you can still change is ${first}`);
    }
    const span = spanDays(input.from, input.to);
    if (span === null || span < 0 || span >= MAX_PAUSE_DAYS) {
      throw new BadRequestException('Choose a pause of 60 days or less');
    }
    const plans = await this.prisma.subscription.findMany({ where: { customerId: id, status: 'ACTIVE' }, select: { id: true } });
    if (plans.length === 0) {
      throw new BadRequestException('This customer has no running plan');
    }
    await this.prisma.pause.createMany({
      data: plans.map((plan) => ({ subscriptionId: plan.id, fromDate: asDay(input.from), toDate: asDay(input.to), reason: 'staff' })),
    });
    await this.schedules.generate(now);
    return { plans: plans.length };
  }

  /** Bring milk back from the first open day. A plan the wallet paused starts again on the next top-up instead. */
  async resume(id: string, now = new Date()): Promise<{ plans: number }> {
    await this.requireCustomer(id);
    const first = await this.firstOpenDay(now);
    const plans = await this.prisma.subscription.findMany({
      where: { customerId: id, status: { in: ['ACTIVE', 'PAUSED'] } },
      include: { pauses: true, changes: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const open = plans.filter((plan) => !(plan.status === 'PAUSED' && plan.changes[0]?.source === 'WALLET'));
    if (plans.length > 0 && open.length === 0) {
      throw new BadRequestException('The wallet is empty. The plan starts again on the next top-up');
    }
    for (const plan of open) {
      const change = resumeFrom(
        plan.pauses.map((pause) => ({ id: pause.id, fromDate: dayIso(pause.fromDate), toDate: dayIso(pause.toDate) })),
        first,
        addIsoDays(first, -1),
      );
      await this.prisma.$transaction(async (tx) => {
        await tx.pause.deleteMany({ where: { id: { in: change.remove } } });
        for (const item of change.shorten) {
          await tx.pause.update({ where: { id: item.id }, data: { toDate: asDay(item.toDate) } });
        }
        if (plan.status === 'PAUSED') {
          await tx.subscription.update({ where: { id: plan.id }, data: { status: 'ACTIVE' } });
          await tx.subscriptionChange.create({
            data: { subscriptionId: plan.id, qtyPerDay: plan.qtyPerDay, slot: plan.slot, status: 'ACTIVE', source: 'ADMIN' },
          });
        }
      });
    }
    await this.schedules.generate(now);
    return { plans: open.length };
  }

  private async firstOpenDay(now: Date): Promise<string> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } });
    return earliestChangeDate(now, typeof row?.value === 'string' && /^\d{2}:\d{2}$/.test(row.value) ? row.value : '21:00');
  }

  /** Charges less what was credited back, plus confirmed invoice payments. */
  private async spend(customerId: string, walletId: string | null): Promise<number> {
    const [ledger, payments] = await Promise.all([
      walletId
        ? this.prisma.ledgerEntry.aggregate({
            where: { walletId, OR: [{ type: { in: ['DELIVERY_CHARGE', 'ORDER_CHARGE', 'CREDIT'] } }, { type: 'REVERSAL', refType: { in: ['Order', 'Delivery'] } }] },
            _sum: { amount: true },
          })
        : null,
      this.prisma.payment.aggregate({ where: { customerId, status: 'CONFIRMED' }, _sum: { amount: true } }),
    ]);
    return Math.max(0, -(ledger?._sum.amount ?? 0)) + (payments._sum.amount ?? 0);
  }

  private async requireCustomer(id: string): Promise<void> {
    if (!(await this.prisma.customer.findUnique({ where: { id }, select: { id: true } }))) {
      throw new NotFoundException('Customer not found');
    }
  }

  private async timeline(customerId: string, joinedAt: Date): Promise<TimelineEvent[]> {
    const latest = { take: TIMELINE_ROWS };
    const [deliveries, topUps, referrals, tickets, orders, changes] = await Promise.all([
      this.prisma.delivery.findMany({
        where: { subscription: { customerId }, status: { in: ['DELIVERED', 'FAILED', 'MISSED'] } },
        orderBy: { date: 'desc' },
        ...latest,
        include: { proof: true, rating: true, subscription: { select: { product: { select: { unit: true } } } } },
      }),
      this.prisma.topUp.findMany({ where: { wallet: { customerId }, status: 'CONFIRMED' }, orderBy: { updatedAt: 'desc' }, ...latest }),
      this.prisma.referral.findMany({
        where: { referrerId: customerId, rewardedAt: { not: null } },
        orderBy: { rewardedAt: 'desc' },
        ...latest,
        include: { referee: { select: { name: true } } },
      }),
      this.prisma.ticket.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, ...latest }),
      this.prisma.order.findMany({ where: { customerId, status: { not: 'PENDING' } }, orderBy: { createdAt: 'desc' }, ...latest }),
      this.prisma.subscriptionChange.findMany({
        where: { subscription: { customerId }, status: { in: ['PAUSED', 'ACTIVE'] } },
        orderBy: { createdAt: 'desc' },
        ...latest,
      }),
    ]);
    const referralKeys = referrals.map((row) => `referral:${row.id}:referrer`);
    const deliveryIds = deliveries.filter((row) => row.status !== 'DELIVERED').map((row) => row.id);
    const money = await this.prisma.ledgerEntry.findMany({
      where: { OR: [{ idempotencyKey: { in: referralKeys } }, { type: 'CREDIT', refType: 'Delivery', refId: { in: deliveryIds } }] },
      select: { idempotencyKey: true, refId: true, amount: true },
    });
    const events: TimelineEvent[] = [
      ...deliveries.map((row) =>
        event(row.proof?.createdAt ?? row.updatedAt, row.status === 'DELIVERED' ? 'DELIVERED' : 'FAILED', {
          qty: row.qty,
          unit: row.subscription.product.unit,
          proof: row.proof?.type ?? null,
          stars: row.rating?.stars ?? null,
          text: row.failureReason,
          amount: row.status === 'DELIVERED' ? null : (money.find((entry) => entry.refId === row.id)?.amount ?? null),
        }),
      ),
      ...topUps.map((row) => event(row.updatedAt, 'TOPUP', { amount: row.amount, method: row.gateway, promo: row.promoCode })),
      ...referrals.map((row) =>
        event(row.rewardedAt ?? row.createdAt, 'REFERRAL', {
          text: row.referee?.name ?? null,
          amount: money.find((entry) => entry.idempotencyKey === `referral:${row.id}:referrer`)?.amount ?? null,
        }),
      ),
      ...tickets.map((row) => event(row.createdAt, 'TICKET', { number: row.number, text: row.subject, status: row.status })),
      ...orders.map((row) => event(row.createdAt, 'ORDER', { number: row.number, amount: row.total, status: row.status })),
      ...changes
        .filter((row) => row.createdAt.getTime() - joinedAt.getTime() > 60_000)
        .map((row) => event(row.createdAt, row.status === 'PAUSED' ? 'PAUSED' : 'RESUMED', { qty: row.qtyPerDay, source: row.source })),
      event(joinedAt, 'JOINED', {}),
    ];
    return events.sort((left, right) => right.at.localeCompare(left.at)).slice(0, TIMELINE_ROWS);
  }
}

function event(at: Date, kind: TimelineEvent['kind'], fields: Partial<TimelineEvent>): TimelineEvent {
  return {
    amount: null,
    qty: null,
    unit: null,
    method: null,
    promo: null,
    text: null,
    proof: null,
    stars: null,
    number: null,
    status: null,
    source: null,
    ...fields,
    at: at.toISOString(),
    kind,
  };
}
