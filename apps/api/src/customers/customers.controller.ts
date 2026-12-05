import { Controller, Get, Inject } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { RequirePermission } from '../auth/metadata.js';

type SubscriptionRow = {
  id: string;
  name: string;
  phone: string;
  zone: string;
  product: string;
  qtyPerDay: number;
  slot: string;
  startDate: string;
  status: 'ACTIVE' | 'PAUSED';
  nextDate: string | null;
  nextStatus: string | null;
};

type ChangeRow = {
  id: string;
  name: string;
  phone: string;
  qtyPerDay: number;
  slot: string;
  status: string;
  source: string;
  at: string;
};

type TicketRow = {
  id: string;
  name: string;
  phone: string;
  subject: string;
  status: string;
};

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  area: string;
  address: string;
  status: 'OUT_OF_ZONE';
};

/** Calendar date as stored: UTC midnight for the business date. */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}


@Controller('customers')
export class CustomersController {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  @Get()
  @RequirePermission('support.read')
  async list(): Promise<{ subscriptions: SubscriptionRow[]; leads: LeadRow[]; changes: ChangeRow[]; tickets: TicketRow[] }> {
    const today = businessDateIso(new Date());
    const customers = await this.prisma.customer.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'PAUSED'] } },
          include: {
            product: true,
            address: { include: { zone: true } },
            deliveries: true,
            changes: { orderBy: { createdAt: 'desc' }, take: 5 },
          },
          orderBy: { updatedAt: 'desc' },
          take: 1,
        },
        tickets: { where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take: 3 },
      },
    });
    const subscriptions: SubscriptionRow[] = [];
    const changes: ChangeRow[] = [];
    const tickets: TicketRow[] = [];
    for (const customer of customers) {
      const subscription = customer.subscriptions[0];
      if (subscription && (subscription.status === 'ACTIVE' || subscription.status === 'PAUSED')) {
        const upcoming = subscription.deliveries
          .filter((delivery) => dateOnly(delivery.date) >= today)
          .sort((left, right) => dateOnly(left.date).localeCompare(dateOnly(right.date)))[0];
        subscriptions.push({
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          zone: subscription.address.zone.name,
          product: `${subscription.product.name} ${subscription.product.unit}`,
          qtyPerDay: subscription.qtyPerDay,
          slot: subscription.slot,
          startDate: dateOnly(subscription.startDate),
          status: subscription.status,
          nextDate: upcoming ? dateOnly(upcoming.date) : null,
          nextStatus: upcoming ? upcoming.status : null,
        });
        for (const change of subscription.changes) {
          changes.push({
            id: change.id,
            name: customer.name,
            phone: customer.phone,
            qtyPerDay: change.qtyPerDay,
            slot: change.slot,
            status: change.status,
            source: change.source,
            at: change.createdAt.toISOString(),
          });
        }
      }
      for (const ticket of customer.tickets) {
        tickets.push({
          id: ticket.id,
          name: customer.name,
          phone: customer.phone,
          subject: ticket.subject,
          status: ticket.status,
        });
      }
    }
    changes.sort((left, right) => right.at.localeCompare(left.at));
    const leads = await this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
    return {
      subscriptions,
      changes: changes.slice(0, 30),
      tickets,
      leads: leads.map((lead) => ({
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        area: lead.area,
        address: lead.addressText,
        status: lead.status,
      })),
    };
  }
}
