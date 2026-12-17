import type { WriteRequest } from '../auth/audit.interceptor.js';
import { BusinessService } from './business.service.js';
import { type BusinessSettings } from './rules.js';
export declare class BusinessController {
    private readonly business;
    constructor(business: BusinessService);
    read(): Promise<BusinessSettings>;
    save(body: unknown, request: WriteRequest): Promise<BusinessSettings>;
}
//# sourceMappingURL=business.controller.d.ts.map