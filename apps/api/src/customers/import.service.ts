import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { ScheduleService } from '../schedule/schedule.service.js';
import { planImport, type ImportIssue, type ImportReady } from './import-csv.js';
import type { ZoneShape } from '../whatsapp/zone.js';

export type ImportReport = {
  dryRun: boolean;
  created: number;
  ready: { row: number; name: string; phone: string; zone: string; product: string }[];
  errors: ImportIssue[];
};

@Injectable()
export class ImportService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
  ) {}

  async run(csv: string, dryRun: boolean): Promise<ImportReport> {
    const [zones, products, customers] = await Promise.all([
      this.prisma.zone.findMany(),
      this.prisma.product.findMany(),
      this.prisma.customer.findMany({ select: { phone: true } }),
    ]);
    const plan = planImport(csv, {
      zones: zones.map((zone): ZoneShape => ({
        id: zone.id,
        name: zone.name,
        active: zone.active,
        slots: zone.slots,
        polygon: zone.polygon,
      })),
      products,
      phones: new Set(customers.map((customer) => customer.phone)),
    });
    const ready = plan.ready.map((row) => ({
      row: row.row,
      name: row.name,
      phone: row.phone,
      zone: row.zoneName,
      product: row.productLabel,
    }));
    if (dryRun || plan.ready.length === 0) {
      return { dryRun, created: 0, ready, errors: plan.errors };
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const row of plan.ready) {
          await saveRow(tx, row);
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('A phone in this file was saved by someone else. Check the file and try again.');
      }
      throw error;
    }
    await this.schedule.generate();
    return { dryRun: false, created: plan.ready.length, ready, errors: plan.errors };
  }
}

async function saveRow(tx: Prisma.TransactionClient, row: ImportReady): Promise<void> {
  const customer = await tx.customer.create({
    data: {
      name: row.name,
      phone: row.phone,
      language: row.language,
      whatsappOptIn: row.whatsappOptIn,
      status: 'ACTIVE',
    },
  });
  await tx.wallet.create({ data: { id: `wal_${customer.id}`, customerId: customer.id, balance: 0 } });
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
      changes: {
        create: {
          qtyPerDay: row.qtyPerDay,
          slot: row.slot,
          status: 'ACTIVE',
          source: 'ADMIN',
        },
      },
    },
  });
}
