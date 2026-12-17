import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { BillingService } from './billing.service.js';
export declare class BillingJob implements OnModuleInit, OnModuleDestroy {
    private readonly billing;
    private readonly prisma;
    private queue;
    private worker;
    constructor(billing: BillingService, prisma: PrismaClient);
    onModuleInit(): Promise<void>;
    /** Called at start and after the billing day or hour is changed in settings. */
    reschedule(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    private setting;
}
//# sourceMappingURL=billing.job.d.ts.map