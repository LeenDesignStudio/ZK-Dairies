import { PrismaClient } from '@zk/db';
import { type Week } from './growth.js';
export type Analytics = {
    from: string;
    to: string;
    subscribers: {
        count: number;
        change: number | null;
    };
    churn: {
        percent: number | null;
        change: number | null;
    };
    pouchesPerDay: number;
    onTime: number | null;
    walletShare: number | null;
    weeks: Week[];
    demand: {
        zone: string;
        morning: number;
        evening: number;
    }[];
    riders: {
        id: string;
        name: string;
        zone: string | null;
        onTime: number | null;
        stopSeconds: number | null;
        rating: number | null;
        failed: number | null;
    }[];
};
export declare class AnalyticsService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    view(query: {
        from?: string;
        to?: string;
    }, now?: Date): Promise<Analytics>;
    private plans;
    private walletShare;
}
//# sourceMappingURL=analytics.service.d.ts.map