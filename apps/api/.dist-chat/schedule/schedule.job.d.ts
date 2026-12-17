import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { WalletService } from '../wallet/wallet.service.js';
import { ScheduleService } from './schedule.service.js';
export declare class ScheduleJob implements OnModuleInit, OnModuleDestroy {
    private readonly schedule;
    private readonly wallets;
    private queue;
    private worker;
    constructor(schedule: ScheduleService, wallets: WalletService);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
}
//# sourceMappingURL=schedule.job.d.ts.map