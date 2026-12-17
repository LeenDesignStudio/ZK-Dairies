import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { NotifyService } from '../notify/notify.service.js';
/** "Remind me the day before I'm back." Runs at 18:00, before the evening cut-off. */
export declare class ReminderJob implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly notify;
    private queue;
    private worker;
    constructor(prisma: PrismaClient, notify: NotifyService);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    /** One message per customer, even when several plans come back together. A sent pause is not sent again. */
    run(now?: Date): Promise<{
        sent: number;
    }>;
}
//# sourceMappingURL=reminder.job.d.ts.map