import { PrismaClient } from '@zk/db';
import { type Person, type PersonFilter } from './list.js';
export declare class CustomerListService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    page(filter: PersonFilter, page: number, size: number, now?: Date): Promise<{
        rows: Person[];
        total: number;
        page: number;
        size: number;
        counts: {
            active: number;
            paused: number;
            leads: number;
        };
        zones: {
            id: string;
            name: string;
        }[];
    }>;
    private people;
}
//# sourceMappingURL=list.service.d.ts.map