import { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { Observable } from 'rxjs';
export type WriteRequest = {
    method: string;
    path: string;
    ip?: string;
    params?: Record<string, string | string[] | undefined>;
    headers: Record<string, string | string[] | undefined>;
    user?: {
        id: string;
    };
    auditBefore?: unknown;
};
export declare class AuditInterceptor implements NestInterceptor {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown>;
    private record;
}
//# sourceMappingURL=audit.interceptor.d.ts.map