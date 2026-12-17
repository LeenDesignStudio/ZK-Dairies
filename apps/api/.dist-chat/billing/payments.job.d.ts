import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { PaymentsService } from './payments.service.js';
export declare class PaymentsJob implements OnModuleInit, OnModuleDestroy {
    private readonly payments;
    private readonly prisma;
    private queue;
    private worker;
    constructor(payments: PaymentsService, prisma: PrismaClient);
    onModuleInit(): Promise<void>;
    /** Called at start and after the reminder hour is changed in settings. */
    reschedule(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    private hour;
}
//# sourceMappingURL=payments.job.d.ts.map