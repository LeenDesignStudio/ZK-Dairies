import { PrismaClient } from '@zk/db';
import type { WriteRequest } from '../auth/audit.interceptor.js';
export type TemplateView = {
    id: string;
    name: string;
    language: 'EN' | 'UR';
    category: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    approved: boolean;
    variables: string[];
    body: string;
    buttons: string[];
    metaId: string;
    lastUsedAt: string | null;
};
export declare class MessageTemplatesController {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    list(): Promise<TemplateView[]>;
    create(body: unknown): Promise<TemplateView>;
    update(id: string, body: unknown, request: WriteRequest): Promise<TemplateView>;
}
//# sourceMappingURL=templates.controller.d.ts.map