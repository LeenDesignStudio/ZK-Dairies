import { Controller, Get, Inject } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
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
  status: 'ACTIVE';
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
  async list(): Promise<{ subscriptions: SubscriptionRow[]; leads: LeadRow[] }> {
    const customers = await this.prisma.customer.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { product: true, address: { include: { zone: true } } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    const subscriptions: SubscriptionRow[] = [];
    for (const customer of customers) {
      const subscription = customer.subscriptions[0];
      if (!subscription) {
        continue;
      }
      subscriptions.push({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        zone: subscription.address.zone.name,
        product: `${subscription.product.name} ${subscription.product.unit}`,
        qtyPerDay: subscription.qtyPerDay,
        slot: subscription.slot,
        startDate: dateOnly(subscription.startDate),
        status: 'ACTIVE',
      });
    }
    const leads = await this.prisma.lead.findMany({ orderBy: { createdAt: 'desc' } });
    return {
      subscriptions,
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
