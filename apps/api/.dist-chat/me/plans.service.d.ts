import { PrismaClient } from '@zk/db';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { WalletService } from '../wallet/wallet.service.js';
export type PlanView = {
    id: string;
    productId: string;
    product: string;
    unit: string;
    price: number;
    qty: number;
    slot: string;
    days: number[];
    status: string;
    /** The wallet paused it, so a top-up starts it again. */
    onHold: boolean;
    startDate: string;
    addressId: string;
    address: string;
    zone: string;
    slots: string[];
    pause: {
        from: string;
        to: string;
        openEnded: boolean;
        kind: string;
    } | null;
};
export declare class PlansService {
    private readonly prisma;
    private readonly customers;
    private readonly schedules;
    private readonly wallets;
    constructor(prisma: PrismaClient, customers: CustomerAuthService, schedules: ScheduleService, wallets: WalletService);
    /** The time customers must change tomorrow's delivery by, and the first date still open. */
    cutoff(now?: Date): Promise<{
        time: string;
        from: string;
    }>;
    list(header: string | undefined, now?: Date): Promise<PlanView[]>;
    pause(header: string | undefined, id: string, body: unknown): Promise<{
        from: string;
    }>;
    /** Milk starts again on the first day that is still open for changes. */
    resume(header: string | undefined, id: string): Promise<{
        from: string;
    }>;
    skip(header: string | undefined, id: string, body: unknown): Promise<{
        date: string;
    }>;
    vacation(header: string | undefined, body: unknown): Promise<{
        plans: number;
    }>;
    cancel(header: string | undefined, id: string, body: unknown): Promise<{
        status: 'CANCELLED';
    }>;
    orders(header: string | undefined): Promise<{
        id: string;
        number: number;
        date: string;
        total: number;
        status: string;
        canCancel: boolean;
        cutoff: string;
        address: string;
        lines: {
            productId: string;
            product: string;
            unit: string;
            qty: number;
            amount: number;
        }[];
    }[]>;
    /** The charge is reversed in the ledger. The key makes a second tap return the same reversal. */
    cancelOrder(header: string | undefined, id: string): Promise<{
        status: 'CANCELLED';
    }>;
    /** A date the customer may still change. Without a date, the first one. */
    openDay(value?: string): Promise<string>;
    private own;
}
//# sourceMappingURL=plans.service.d.ts.map