import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { TopUpService } from './topup.service.js';
export declare class TopUpJob implements OnModuleInit, OnModuleDestroy {
    private readonly topups;
    private queue;
    private worker;
    constructor(topups: TopUpService);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
}
//# sourceMappingURL=topup.job.d.ts.map