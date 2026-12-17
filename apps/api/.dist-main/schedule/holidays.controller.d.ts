import type { WriteRequest } from '../auth/audit.interceptor.js';
import { HolidaysService } from './holidays.service.js';
export declare class HolidaysController {
    private readonly holidays;
    constructor(holidays: HolidaysService);
    list(): ReturnType<HolidaysService['list']>;
    create(body: unknown): Promise<{
        id: string;
    }>;
    update(id: string, body: unknown, request: WriteRequest): Promise<{
        id: string;
    }>;
    remove(id: string, request: WriteRequest): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=holidays.controller.d.ts.map