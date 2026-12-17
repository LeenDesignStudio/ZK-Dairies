import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { BillingService } from '../billing/billing.service.js';
import { addIsoDays, isoWeekday } from '../schedule/plan.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { earliestChangeDate, parseCutoff } from '../whatsapp/cutoff.js';

const LOOK_BACK_DAYS = 14;
const MAX_DAY_QTY = 20;
const MOVED = 'Moved to ';

export type CreditResult = { id: string; result: 'CREDIT_NOTE' | 'WALLET' | 'NOT_CHARGED'; amount: number };

const asDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const isoOf = (value: Date): string => value.toISOString().slice(0, 10);

/** The two things an agent does about a pouch that never came: give the money back, or send it another day. */
@Injectable()
export class RemediesService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(WalletService) private readonly wallet: WalletService,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
  ) {}

  async recent(customerId: string, now = new Date()) {
    const today = businessDateIso(now);
    const rows = await this.prisma.delivery.findMany({
      where: {
        subscription: { customerId },
        status: { in: ['DELIVERED', 'FAILED', 'MISSED'] },
        date: { gte: asDate(addIsoDays(today, -LOOK_BACK_DAYS)), lte: asDate(today) },
      },
      include: { subscription: { include: { product: true } } },
      orderBy: { date: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      date: isoOf(row.date),
      slot: row.slot,
      qty: row.qty,
      unit: row.subscription.product.unit,
      status: row.status,
      amount: row.qty * (row.unitPrice ?? row.subscription.product.price),
      moved: row.failureNote?.includes(MOVED) ?? false,
    }));
  }

  async credit(deliveryId: string, now = new Date()): Promise<CreditResult> {
    const delivery = await this.load(deliveryId, now);
    const amount = delivery.qty * (delivery.unitPrice ?? delivery.subscription.product.price);
    if (delivery.status === 'DELIVERED') {
      // Claimed by status, so pressing the button twice pays once.
      const claimed = await this.prisma.delivery.updateMany({
        where: { id: deliveryId, status: 'DELIVERED' },
        data: { status: 'MISSED', failureReason: 'other', failureNote: 'Customer says it did not arrive' },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('That delivery was already credited');
      }
      const invoice = await this.invoiceFor(deliveryId, delivery.subscription.customerId, delivery.date);
      if (invoice) {
        const value = Math.min(amount, invoice.total);
        await this.billing.creditNote({ invoiceId: invoice.id, amount: value, reason: `Missed delivery ${isoOf(delivery.date)}` }, now);
        return { id: deliveryId, result: 'CREDIT_NOTE', amount: value };
      }
    }
    const before = await this.balance(delivery.subscription.customerId);
    await this.wallet.creditUndelivered(deliveryId, now);
    const credited = (await this.balance(delivery.subscription.customerId)) - before;
    return credited > 0 ? { id: deliveryId, result: 'WALLET', amount: credited } : { id: deliveryId, result: 'NOT_CHARGED', amount: 0 };
  }

  async reschedule(deliveryId: string, date: string, now = new Date()): Promise<{ id: string; date: string; qty: number }> {
    const delivery = await this.load(deliveryId, now);
    if (delivery.status === 'DELIVERED') {
      throw new BadRequestException('That delivery is marked delivered. Credit it first.');
    }
    if (delivery.failureNote?.includes(MOVED)) {
      throw new BadRequestException('That delivery was already moved');
    }
    const plan = delivery.subscription;
    const earliest = earliestChangeDate(now, await this.cutoff());
    if (date < earliest || date > addIsoDays(earliest, 30)) {
      throw new BadRequestException(`The first day you can choose is ${earliest}`);
    }
    if (plan.status !== 'ACTIVE' || !plan.days.includes(isoWeekday(date)) || plan.pauses.some((pause) => asDate(date) >= pause.fromDate && asDate(date) <= pause.toDate)) {
      throw new BadRequestException('This customer has no delivery that day');
    }
    const where = { subscriptionId_date: { subscriptionId: plan.id, date: asDate(date) } };
    const existing = await this.prisma.dayChange.findUnique({ where });
    const qty = (existing?.qty ?? plan.qtyPerDay) + delivery.qty;
    if (qty > MAX_DAY_QTY) {
      throw new BadRequestException('That is too many pouches for one day');
    }
    await this.prisma.$transaction([
      this.prisma.dayChange.upsert({
        where,
        create: { subscriptionId: plan.id, date: asDate(date), qty, source: 'ADMIN' },
        update: { qty, source: 'ADMIN' },
      }),
      this.prisma.delivery.update({
        where: { id: deliveryId },
        data: { failureNote: [delivery.failureNote, `${MOVED}${date}`].filter(Boolean).join('. ') },
      }),
    ]);
    await this.schedule.generate(now);
    return { id: deliveryId, date, qty };
  }

  private async load(id: string, now: Date) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id },
      include: { subscription: { include: { product: true, pauses: true } } },
    });
    if (!delivery) {
      throw new NotFoundException('Delivery not found');
    }
    if (!['DELIVERED', 'FAILED', 'MISSED'].includes(delivery.status)) {
      throw new BadRequestException('That delivery has not finished yet');
    }
    if (isoOf(delivery.date) < addIsoDays(businessDateIso(now), -LOOK_BACK_DAYS)) {
      throw new BadRequestException('That delivery is more than 14 days old. Use a credit note in Billing.');
    }
    return delivery;
  }

  /** The invoice that billed this day. A day already paid from the wallet is not on an invoice. */
  private async invoiceFor(deliveryId: string, customerId: string, date: Date): Promise<{ id: string; total: number } | null> {
    const charged = await this.prisma.ledgerEntry.count({ where: { refType: 'Delivery', refId: deliveryId } });
    if (charged > 0) {
      return null;
    }
    return this.prisma.invoice.findFirst({
      where: {
        customerId,
        kind: 'INVOICE',
        status: { in: ['ISSUED', 'PAID'] },
        periodStart: { lte: date },
        periodEnd: { gte: date },
      },
      select: { id: true, total: true },
    });
  }

  private async balance(customerId: string): Promise<number> {
    return (await this.prisma.wallet.findUnique({ where: { customerId }, select: { balance: true } }))?.balance ?? 0;
  }

  private async cutoff(): Promise<string> {
    const value = (await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } }))?.value;
    return typeof value === 'string' && parseCutoff(value) !== null ? value : '21:00';
  }
}
