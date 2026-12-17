import { PrismaClient } from '@zk/db';
import { AccountsService, type AddInput } from './accounts.service.js';
export type LeadState = 'OUT_OF_ZONE' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';
export type LeadRow = {
    id: string;
    name: string;
    phone: string;
    area: string;
    address: string;
    lat: string | null;
    lng: string | null;
    wantedQty: number | null;
    wantedUnit: string | null;
    wantedSlot: string | null;
    status: LeadState;
    customerId: string | null;
    at: string;
};
export declare class LeadsService {
    private readonly prisma;
    private readonly accounts;
    constructor(prisma: PrismaClient, accounts: AccountsService);
    list(now?: Date): Promise<{
        stats: {
            thisMonth: number;
            change: number;
            topArea: {
                name: string;
                count: number;
            } | null;
            converted: number;
            litresPerDay: number;
            open: number;
        };
        rows: LeadRow[];
    }>;
    get(id: string): Promise<LeadRow>;
    setStatus(id: string, status: Exclude<LeadState, 'CONVERTED'>): Promise<LeadRow>;
    convert(id: string, input: Omit<AddInput, 'phone'>, now?: Date): Promise<{
        id: string;
        customerId: string;
    }>;
    exportCsv(): Promise<{
        csv: string;
    }>;
}
//# sourceMappingURL=leads.service.d.ts.map