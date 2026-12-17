import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { toCsv } from '../reports/sheet.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { AccountsService, zoneShape } from './accounts.service.js';
import { planImport, type ImportIssue } from './import-csv.js';

export type ImportReport = {
  dryRun: boolean;
  created: number;
  ready: { row: number; name: string; phone: string; zone: string; product: string }[];
  errors: ImportIssue[];
  existing: ImportIssue[];
  /** The rows that were left out, as a CSV to fix and upload again. */
  errorReport: string;
};

@Injectable()
export class ImportService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  async run(csv: string, dryRun: boolean, now = new Date()): Promise<ImportReport> {
    const [zones, products, customers, earliest] = await Promise.all([
      this.prisma.zone.findMany(),
      this.prisma.product.findMany(),
      this.prisma.customer.findMany({ select: { phone: true } }),
      this.accounts.earliest(now),
    ]);
    const plan = planImport(csv, {
      zones: zones.map(zoneShape),
      products,
      phones: new Set(customers.map((customer) => customer.phone)),
      earliest,
    });
    const report = {
      ready: plan.ready.map((row) => ({ row: row.row, name: row.name, phone: row.phone, zone: row.zoneName, product: row.productLabel })),
      errors: plan.errors,
      existing: plan.existing,
      errorReport: toCsv(
        ['row', 'phone', 'problem'],
        [...plan.errors, ...plan.existing].map((issue) => [String(issue.row), issue.phone, issue.message]),
      ),
    };
    if (dryRun || plan.ready.length === 0) {
      return { dryRun, created: 0, ...report };
    }
    try {
      await this.prisma.$transaction(
        async (tx) => {
          for (const row of plan.ready) {
            await this.accounts.save(tx, row);
          }
        },
        { timeout: 120_000 },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('A phone in this file was saved by someone else. Check the file and try again.');
      }
      throw error;
    }
    await this.schedule.generate();
    return { dryRun: false, created: plan.ready.length, ...report };
  }
}
