import { AuditService } from './audit.service.js';
export declare class AuditController {
    private readonly audit;
    constructor(audit: AuditService);
    list(query: unknown): ReturnType<AuditService['page']>;
    exportLog(query: unknown): Promise<{
        csv: string;
    }>;
}
//# sourceMappingURL=audit.controller.d.ts.map