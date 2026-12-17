import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { ScheduleService } from '../schedule/schedule.service.js';
import { earliestStartDate, parseCutoff } from '../whatsapp/cutoff.js';
import { zoneForPoint, type ZoneShape } from '../whatsapp/zone.js';
import { importPhone } from './import-csv.js';

type SlotName = 'MORNING' | 'EVENING';

export type NewAccount = {
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  whatsappOptIn: boolean;
  label: string;
  address: string;
  lat: string;
  lng: string;
  instructions: string | null;
  zoneId: string;
  productId: string;
  qtyPerDay: number;
  slot: SlotName;
  startDate: string;
};

export type AddInput = Omit<NewAccount, 'zoneId' | 'lat' | 'lng' | 'label'> & { lat: number; lng: number };

const START = { MORNING: ['cutoff.morning', '05:00'], EVENING: ['cutoff.evening', '14:00'] } as const;

export function zoneShape(zone: { id: string; name: string; active: boolean; slots: SlotName[]; polygon: unknown }): ZoneShape {
  return { id: zone.id, name: zone.name, active: zone.active, slots: zone.slots, polygon: zone.polygon };
}

/** One way to open a customer account, shared by Add customer, lead conversion, and the CSV import. */
@Injectable()
export class AccountsService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
  ) {}

  async earliest(now = new Date()): Promise<Record<SlotName, string>> {
    const rows = await this.prisma.setting.findMany({ where: { key: { in: [START.MORNING[0], START.EVENING[0]] } } });
    const read = (slot: SlotName): string => {
      const value = rows.find((row) => row.key === START[slot][0])?.value;
      return earliestStartDate(now, typeof value === 'string' && parseCutoff(value) !== null ? value : START[slot][1]);
    };
    return { MORNING: read('MORNING'), EVENING: read('EVENING') };
  }

  async options(now = new Date()): Promise<{
    products: { id: string; label: string }[];
    earliest: Record<SlotName, string>;
  }> {
    const [products, earliest] = await Promise.all([
      this.prisma.product.findMany({ where: { active: true, addon: false }, orderBy: [{ name: 'asc' }, { unit: 'asc' }] }),
      this.earliest(now),
    ]);
    return { products: products.map((row) => ({ id: row.id, label: `${row.name} ${row.unit}` })), earliest };
  }

  async add(input: AddInput, now = new Date()): Promise<{ id: string }> {
    const phone = importPhone(input.phone);
    if (phone.length < 11 || phone.length > 16) {
      throw new BadRequestException('Phone needs a full number');
    }
    const [zones, product, earliest, known] = await Promise.all([
      this.prisma.zone.findMany(),
      this.prisma.product.findUnique({ where: { id: input.productId } }),
      this.earliest(now),
      this.prisma.customer.findUnique({ where: { phone }, include: { subscriptions: { select: { status: true } } } }),
    ]);
    if (!product?.active) {
      throw new BadRequestException('Unknown product');
    }
    const zone = zoneForPoint(zones.map(zoneShape), input.lat, input.lng);
    if (!zone) {
      throw new BadRequestException('This address is outside the delivery area');
    }
    if (!zone.slots.includes(input.slot)) {
      throw new BadRequestException('This zone does not offer that slot');
    }
    if (input.startDate < earliest[input.slot]) {
      throw new BadRequestException(`Start date is before the cut-off. The first date is ${earliest[input.slot]}`);
    }
    // Writing to us on WhatsApp makes a customer row with no plan. That row is filled in, not refused.
    if (known?.subscriptions.some((row) => row.status !== 'CANCELLED')) {
      throw new BadRequestException('This phone is already a customer');
    }
    const row: NewAccount = {
      ...input,
      phone,
      label: 'Home',
      lat: input.lat.toFixed(6),
      lng: input.lng.toFixed(6),
      zoneId: zone.id,
    };
    const id = await this.prisma.$transaction((tx) => this.save(tx, row, known?.id));
    await this.schedule.generate(now);
    return { id };
  }

  async save(tx: Prisma.TransactionClient, row: NewAccount, knownId?: string): Promise<string> {
    const person = { name: row.name, language: row.language, whatsappOptIn: row.whatsappOptIn, status: 'ACTIVE' as const };
    const customer = knownId
      ? await tx.customer.update({ where: { id: knownId }, data: person })
      : await tx.customer.create({ data: { ...person, phone: row.phone } });
    await tx.wallet.upsert({
      where: { customerId: customer.id },
      create: { id: `wal_${customer.id}`, customerId: customer.id, balance: 0 },
      update: {},
    });
    const address = await tx.address.create({
      data: {
        customerId: customer.id,
        label: row.label,
        text: row.address,
        lat: row.lat,
        lng: row.lng,
        zoneId: row.zoneId,
        instructions: row.instructions,
      },
    });
    await tx.subscription.create({
      data: {
        customerId: customer.id,
        addressId: address.id,
        productId: row.productId,
        qtyPerDay: row.qtyPerDay,
        slot: row.slot,
        startDate: new Date(`${row.startDate}T00:00:00.000Z`),
        status: 'ACTIVE',
        changes: { create: { qtyPerDay: row.qtyPerDay, slot: row.slot, status: 'ACTIVE', source: 'ADMIN' } },
      },
    });
    return customer.id;
  }
}
