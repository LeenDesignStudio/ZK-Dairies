import { PrismaClient } from '@zk/db';
import { type SegmentRule } from '../notify/segments.js';
export type SegmentRow = {
    id: string;
    name: string;
    rules: SegmentRule[];
    customers: number;
    updatedAt: string;
};
export declare class SegmentService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    list(): Promise<SegmentRow[]>;
    /** How many customers match lines that are still being written. */
    count(rules: string | undefined): Promise<{
        customers: number;
    }>;
    add(body: unknown): Promise<{
        id: string;
    }>;
    edit(id: string, body: unknown): Promise<{
        id: string;
    }>;
    remove(id: string): Promise<{
        id: string;
    }>;
    private size;
    private saving;
}
//# sourceMappingURL=segment.service.d.ts.map