import { PrismaClient } from '@zk/db';
import type { AuthUser } from '../auth/auth-user.js';
export type RiderRecon = {
    id: string | null;
    riderId: string;
    name: string;
    zone: string;
    expected: number;
    collected: number;
    handed: number;
    variance: number;
    reason: string;
    note: string;
    closed: boolean;
};
export type DayRecon = {
    date: string;
    stock: {
        loaded: number;
        delivered: number;
        returned: number;
        damaged: number;
        gap: number;
    };
    riders: RiderRecon[];
};
export declare class ReconciliationService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    day(date: string): Promise<DayRecon>;
    close(input: {
        date: string;
        riderId: string;
        handed: number;
        reason: string;
        note: string;
    }, user: AuthUser): Promise<RiderRecon>;
    correct(id: string, input: {
        handed: number;
        reason: string;
        note: string;
    }, user: AuthUser): Promise<RiderRecon>;
}
//# sourceMappingURL=reconciliation.service.d.ts.map