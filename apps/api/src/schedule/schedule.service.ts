import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { businessDateIso } from '@zk/shared';
import { planSchedule, windowDates, type PlanSubscription, type SlotName } from './plan.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);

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
export class ScheduleService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async holidays(): Promise<string[]> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'holidays' } });
    if (!row || !Array.isArray(row.value)) {
      return [];
    }
    return row.value.filter((value): value is string => typeof value === 'string' && DATE.test(value));
  }

  async generate(now = new Date()): Promise<{ written: number }> {
    const today = businessDateIso(now);
    const dates = windowDates(today);
    const [subscriptions, existing, holidays] = await Promise.all([
      this.prisma.subscription.findMany({
        where: { status: { in: ['ACTIVE', 'PAUSED', 'CANCELLED'] } },
        include: { address: { include: { zone: true } }, pauses: true },
      }),
      this.prisma.delivery.findMany({
        where: { date: { gte: asDate(dates[0] ?? today), lte: asDate(dates[dates.length - 1] ?? today) } },
      }),
      this.holidays(),
    ]);
    const planned = planSchedule({
      today,
      holidays,
      subscriptions: subscriptions.map(
        (subscription): PlanSubscription => ({
          id: subscription.id,
          slot: slotOf(subscription.slot),
          qtyPerDay: subscription.qtyPerDay,
          status: subscription.status,
          startDate: iso(subscription.startDate),
          zoneId: subscription.address.zoneId,
          zoneSlots: subscription.address.zone.slots.map(slotOf),
          pauses: subscription.pauses.map((pause) => ({ fromDate: iso(pause.fromDate), toDate: iso(pause.toDate) })),
        }),
      ),
      existing: existing.map((delivery) => ({
        id: delivery.id,
        subscriptionId: delivery.subscriptionId,
        date: iso(delivery.date),
        slot: slotOf(delivery.slot),
        qty: delivery.qty,
        status: delivery.status,
        zoneId: delivery.zoneId,
        riderId: delivery.riderId,
      })),
    });
    await this.prisma.$transaction(async (tx) => {
      for (const row of planned) {
        const date = asDate(row.date);
        await tx.delivery.upsert({
          where: {
            subscriptionId_date_slot: { subscriptionId: row.subscriptionId, date, slot: row.slot },
          },
          create: {
            subscriptionId: row.subscriptionId,
            date,
            slot: row.slot,
            zoneId: row.zoneId,
            qty: row.qty,
            status: row.status,
            riderId: row.riderId,
          },
          update: { zoneId: row.zoneId, qty: row.qty, status: row.status },
        });
      }
    });
    return { written: planned.length };
  }

  async setHoliday(date: string, marked: boolean, now = new Date()): Promise<string[]> {
    if (!DATE.test(date)) {
      throw new BadRequestException('date: invalid');
    }
    const current = new Set(await this.holidays());
    if (marked) {
      current.add(date);
    } else {
      current.delete(date);
    }
    const holidays = [...current].sort();
    await this.prisma.setting.upsert({
      where: { key: 'holidays' },
      create: { key: 'holidays', value: holidays },
      update: { value: holidays },
    });
    await this.generate(now);
    return holidays;
  }

  async assignRider(id: string, riderId: string | null): Promise<{ id: string; riderId: string | null }> {
    const delivery = await this.prisma.delivery.findUnique({ where: { id } });
    if (!delivery) {
      throw new NotFoundException('Delivery not found');
    }
    if (LOCKED.has(delivery.status)) {
      throw new BadRequestException('That delivery can no longer be changed');
    }
    if (riderId !== null) {
      const rider = await this.prisma.rider.findFirst({ where: { id: riderId, active: true } });
      if (!rider) {
        throw new BadRequestException('riderId: unknown');
      }
    }
    const updated = await this.prisma.delivery.update({ where: { id }, data: { riderId } });
    return { id: updated.id, riderId: updated.riderId };
  }

  async view(now = new Date()): Promise<{
    today: string;
    holidays: string[];
    days: { date: string; pouches: number }[];
    zones: { id: string; name: string }[];
    riders: { id: string; name: string; zoneIds: string[] }[];
    rows: {
      id: string;
      date: string;
      slot: SlotName;
      customer: string;
      phone: string;
      address: string;
      zone: string;
      zoneId: string;
      qty: number;
      unit: string;
      riderId: string | null;
      rider: string | null;
      status: string;
    }[];
  }> {
    const today = businessDateIso(now);
    const dates = windowDates(today);
    const [deliveries, holidays, zones, riders] = await Promise.all([
      this.prisma.delivery.findMany({
        where: {
          date: { gte: asDate(dates[0] ?? today), lte: asDate(dates[dates.length - 1] ?? today) },
          status: { not: 'SKIPPED' },
        },
        include: {
          zone: true,
          rider: true,
          subscription: { include: { customer: true, address: true, product: true } },
        },
        orderBy: [{ date: 'asc' }, { zoneId: 'asc' }],
      }),
      this.holidays(),
      this.prisma.zone.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.rider.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        include: { zones: { select: { id: true } } },
      }),
    ]);
    const pouches = new Map<string, number>();
    for (const date of dates) {
      pouches.set(date, 0);
    }
    for (const delivery of deliveries) {
      const date = iso(delivery.date);
      pouches.set(date, (pouches.get(date) ?? 0) + delivery.qty);
    }
    return {
      today,
      holidays,
      days: dates.map((date) => ({ date, pouches: pouches.get(date) ?? 0 })),
      zones,
      riders: riders.map((rider) => ({ id: rider.id, name: rider.name, zoneIds: rider.zones.map((zone) => zone.id) })),
      rows: deliveries.map((delivery) => ({
        id: delivery.id,
        date: iso(delivery.date),
        slot: slotOf(delivery.slot),
        customer: delivery.subscription.customer.name,
        phone: delivery.subscription.customer.phone,
        address: delivery.subscription.address.text,
        zone: delivery.zone.name,
        zoneId: delivery.zoneId,
        qty: delivery.qty,
        unit: delivery.subscription.product.unit,
        riderId: delivery.riderId,
        rider: delivery.rider?.name ?? null,
        status: delivery.status,
      })),
    };
  }
}
