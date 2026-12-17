import { PrismaClient } from '@zk/db';
import { type HandoverFile } from './export.js';
export declare class HandoverService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    exportBooks(now?: Date): Promise<HandoverFile>;
}
//# sourceMappingURL=handover.service.d.ts.map