import { PrismaClient } from '@zk/db';
import { type AuditChange } from './describe.js';
export type AuditQuery = {
    q?: string;
    userId?: string;
    method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    from?: string;
    to?: string;
};
export type AuditRow = {
    id: string;
    actorId: string | null;
    actorName: string | null;
    role: string | null;
    action: string;
    entity: string;
    entityId: string;
    /** The number or name staff know the record by. Null when there is none. */
    label: string | null;
    changes: AuditChange[];
    failed: boolean;
    before: unknown;
    after: unknown;
    ip: string | null;
    userAgent: string | null;
    createdAt: string;
};
export declare class AuditService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    page(query: AuditQuery, page: number): Promise<{
        rows: AuditRow[];
        total: number;
        page: number;
        size: number;
        users: {
            id: string;
            name: string;
        }[];
    }>;
    exportCsv(query: AuditQuery): Promise<{
        csv: string;
    }>;
    private where;
    /** T-12, INV-12 and PM-12 find the record behind the number. */
    private byNumber;
    private describe;
    private labels;
}
//# sourceMappingURL=audit.service.d.ts.map