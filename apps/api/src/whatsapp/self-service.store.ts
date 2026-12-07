import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { balanceDue } from '../customers/balance.js';
import { WalletService } from '../wallet/wallet.service.js';
import { slaDueAt } from '../support/handoff.js';
import type { DeliverySnap, PauseSnap, SelfStore, Subscriber } from './self-service.js';
import type { SlotName } from './register.js';

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function iso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function slotOf(value: string): SlotName {
  return value === 'EVENING' ? 'EVENING' : 'MORNING';
}

@Injectable()
export class PrismaSelfStore implements SelfStore {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(forwardRef(() => WalletService)) private readonly wallet: WalletService,
  ) {}

  async changeCutoff(): Promise<string> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'cutoff.changes' } });
    if (!row || typeof row.value !== 'string') {
      throw new Error('cutoff.changes is not a time');
    }
    return row.value;
  }

  async subscriber(phone: string): Promise<Subscriber | null> {
    const customer = await this.prisma.customer.findUnique({
      where: { phone },
      include: {
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'PAUSED'] } },
          orderBy: { updatedAt: 'desc' },
          take: 1,
          include: {
            address: { include: { zone: true } },
            deliveries: true,
            pauses: true,
          },
        },
        invoices: { orderBy: { createdAt: 'desc' } },
        payments: { select: { status: true, amount: true, invoiceId: true } },
      },
    });
    const subscription = customer?.subscriptions[0];
    if (!customer || !subscription || (subscription.status !== 'ACTIVE' && subscription.status !== 'PAUSED')) {
      return null;
    }
    const invoice = customer.invoices.find((row) => row.kind === 'INVOICE') ?? customer.invoices[0];
    const balance = balanceDue(
      customer.invoices.map((row) => ({ id: row.id, status: row.status, total: row.total, carried: row.carriedAt !== null })),
      customer.payments,
    );
    return {
      customerId: customer.id,
      subscriptionId: subscription.id,
      qtyPerDay: subscription.qtyPerDay,
      slot: slotOf(subscription.slot),
      status: subscription.status,
      zoneId: subscription.address.zoneId,
      zoneSlots: subscription.address.zone.slots.map(slotOf),
      deliveries: subscription.deliveries.map(
        (delivery): DeliverySnap => ({
          id: delivery.id,
          date: iso(delivery.date),
          slot: slotOf(delivery.slot),
          qty: delivery.qty,
          status: delivery.status,
        }),
      ),
      pauses: subscription.pauses.map(
        (pause): PauseSnap => ({ id: pause.id, fromDate: iso(pause.fromDate), toDate: iso(pause.toDate) }),
      ),
      invoice: invoice
        ? { periodStart: iso(invoice.periodStart), periodEnd: iso(invoice.periodEnd), total: invoice.total }
        : null,
      balance,
    };
  }

  async saveSubscriber(previous: Subscriber, next: Subscriber, recordChange: boolean): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.subscription.update({
        where: { id: next.subscriptionId },
        data: { qtyPerDay: next.qtyPerDay, slot: next.slot, status: next.status },
      });
      if (recordChange) {
        await tx.subscriptionChange.create({
          data: {
            subscriptionId: next.subscriptionId,
            qtyPerDay: next.qtyPerDay,
            slot: next.slot,
            status: next.status,
            source: 'WHATSAPP',
          },
        });
      }
      const previousPauseIds = new Set(previous.pauses.map((pause) => pause.id));
      const nextPauseIds = new Set(next.pauses.map((pause) => pause.id));
      for (const id of previousPauseIds) {
        if (!nextPauseIds.has(id)) {
          await tx.pause.delete({ where: { id } });
        }
      }
      for (const pause of next.pauses) {
        const data = { fromDate: asDate(pause.fromDate), toDate: asDate(pause.toDate) };
        if (!previousPauseIds.has(pause.id)) {
          await tx.pause.create({ data: { ...data, subscriptionId: next.subscriptionId } });
        } else if (previous.pauses.some((before) => before.id === pause.id && (before.fromDate !== pause.fromDate || before.toDate !== pause.toDate))) {
          await tx.pause.update({ where: { id: pause.id }, data });
        }
      }
      for (const delivery of next.deliveries) {
        const before = previous.deliveries.find((row) => row.id === delivery.id);
        if (!before) {
          await tx.delivery.create({
            data: {
              subscriptionId: next.subscriptionId,
              date: asDate(delivery.date),
              slot: delivery.slot,
              zoneId: next.zoneId,
              qty: delivery.qty,
              status: delivery.status,
            },
          });
          continue;
        }
        if (before.slot !== delivery.slot || before.qty !== delivery.qty || before.status !== delivery.status) {
          await tx.delivery.update({
            where: { id: delivery.id },
            data: { slot: delivery.slot, qty: delivery.qty, status: delivery.status },
          });
        }
      }
    });
    for (const delivery of next.deliveries) {
      if (delivery.id.startsWith('new-')) {
        continue;
      }
      if (delivery.status === 'MISSED' || delivery.status === 'FAILED') {
        await this.wallet.creditUndelivered(delivery.id);
      }
    }
  }

  async addTicket(input: {
    customerId: string;
    subject: string;
    body: string;
    category: 'COMPLAINT' | 'DELIVERY' | 'BILLING' | 'OTHER';
    priority: 'LOW' | 'NORMAL' | 'HIGH';
  }): Promise<void> {
    const setting = await this.prisma.setting.findUnique({ where: { key: 'ticket.slaHours' } });
    const hours = typeof setting?.value === 'number' ? setting.value : 24;
    await this.prisma.ticket.create({
      data: {
        customerId: input.customerId,
        subject: input.subject,
        category: input.category,
        priority: input.priority,
        slaDueAt: slaDueAt(hours, new Date()),
        messages: { create: { body: input.body, internal: false } },
      },
    });
  }

  async setHandoff(customerId: string): Promise<void> {
    const existing = await this.prisma.conversation.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
    if (!existing) {
      await this.prisma.conversation.create({ data: { customerId, handoffState: 'HUMAN' } });
      return;
    }
    await this.prisma.conversation.update({ where: { id: existing.id }, data: { handoffState: 'HUMAN' } });
  }

  async handoff(phone: string): Promise<'BOT' | 'HUMAN'> {
    const customer = await this.prisma.customer.findUnique({
      where: { phone },
      include: { conversations: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    return customer?.conversations[0]?.handoffState === 'HUMAN' ? 'HUMAN' : 'BOT';
  }
}
