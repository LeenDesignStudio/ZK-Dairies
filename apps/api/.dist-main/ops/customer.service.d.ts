import { PrismaClient } from '@zk/db';
import { ScheduleService } from '../schedule/schedule.service.js';
export type TimelineEvent = {
    at: string;
    kind: 'DELIVERED' | 'FAILED' | 'TOPUP' | 'REFERRAL' | 'TICKET' | 'ORDER' | 'PAUSED' | 'RESUMED' | 'JOINED';
    amount: number | null;
    qty: number | null;
    unit: string | null;
    method: string | null;
    promo: string | null;
    text: string | null;
    proof: string | null;
    stars: number | null;
    number: number | null;
    status: string | null;
    source: string | null;
};
export type Customer360 = {
    id: string;
    name: string;
    phone: string;
    language: string;
    zone: string | null;
    since: string;
    wallet: {
        id: string;
        balance: number;
    } | null;
    spend: number;
    delivered: number;
    missed: number;
    rating: number | null;
    app: {
        active: boolean;
        lastOpen: string | null;
    };
    conversationId: string | null;
    plans: {
        id: string;
        product: string;
        unit: string;
        qty: number;
        slot: string;
        status: string;
        pausedUntil: string | null;
        label: string;
        place: string;
        zone: string;
    }[];
    addresses: {
        id: string;
        label: string;
        text: string;
        instructions: string;
        lat: number;
        lng: number;
        zone: string;
    }[];
    invoice: {
        number: number;
        from: string;
        to: string;
        status: string;
    } | null;
    whatsappOptIn: boolean;
    pausable: string;
    timeline: TimelineEvent[];
};
export declare class CustomerDeskService {
    private readonly prisma;
    private readonly schedules;
    constructor(prisma: PrismaClient, schedules: ScheduleService);
    view(id: string, now?: Date): Promise<Customer360>;
    edit(id: string, body: unknown): Promise<{
        id: string;
    }>;
    /** Pause every running plan for a range of days, the same way the customer app does. */
    pause(id: string, body: unknown, now?: Date): Promise<{
        plans: number;
    }>;
    /** Bring milk back from the first open day. A plan the wallet paused starts again on the next top-up instead. */
    resume(id: string, now?: Date): Promise<{
        plans: number;
    }>;
    private firstOpenDay;
    /** Charges less what was credited back, plus confirmed invoice payments. */
    private spend;
    private requireCustomer;
    private timeline;
}
//# sourceMappingURL=customer.service.d.ts.map