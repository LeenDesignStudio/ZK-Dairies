import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { HolidaysService } from './holidays.service.js';
export declare class HolidaysJob implements OnModuleInit, OnModuleDestroy {
    private readonly holidays;
    private queue;
    private worker;
    constructor(holidays: HolidaysService);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
}
//# sourceMappingURL=holidays.job.d.ts.map