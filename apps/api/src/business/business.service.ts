import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { BillingJob } from '../billing/billing.job.js';
import { PaymentsJob } from '../billing/payments.job.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { SETTING_KEYS, ibanOk, readSettings, type BusinessSettings } from './rules.js';

@Injectable()
export class BusinessService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(BillingJob) private readonly billing: BillingJob,
    @Inject(PaymentsJob) private readonly payments: PaymentsJob,
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
  ) {}

  async read(): Promise<BusinessSettings> {
    const keys = Object.values(SETTING_KEYS).map(([key]) => key);
    return readSettings(await this.prisma.setting.findMany({ where: { key: { in: keys } } }));
  }

  async save(input: BusinessSettings): Promise<BusinessSettings> {
    // An account number that is not an IBAN is fine. One that looks like an IBAN must be right.
    if (/^PK/i.test(input.bankIban) && !ibanOk(input.bankIban)) {
      throw new BadRequestException('Check the IBAN. It should have 24 characters and one of them looks wrong.');
    }
    const before = await this.read();
    await this.prisma.$transaction(
      (Object.keys(SETTING_KEYS) as (keyof BusinessSettings)[]).map((field) => {
        const key = SETTING_KEYS[field][0];
        return this.prisma.setting.upsert({ where: { key }, create: { key, value: input[field] }, update: { value: input[field] } });
      }),
    );
    if (before.billingWeekday !== input.billingWeekday || before.billingHour !== input.billingHour) {
      await this.billing.reschedule();
    }
    if (before.reminderHour !== input.reminderHour) {
      await this.payments.reschedule();
    }
    if (before.windowDays !== input.windowDays) {
      await this.schedule.generate();
    }
    return this.read();
  }
}
