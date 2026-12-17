import { PrismaClient } from '@zk/db';
import { BillingJob } from '../billing/billing.job.js';
import { PaymentsJob } from '../billing/payments.job.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { type BusinessSettings } from './rules.js';
export declare class BusinessService {
    private readonly prisma;
    private readonly billing;
    private readonly payments;
    private readonly schedule;
    constructor(prisma: PrismaClient, billing: BillingJob, payments: PaymentsJob, schedule: ScheduleService);
    read(): Promise<BusinessSettings>;
    save(input: BusinessSettings): Promise<BusinessSettings>;
}
//# sourceMappingURL=business.service.d.ts.map