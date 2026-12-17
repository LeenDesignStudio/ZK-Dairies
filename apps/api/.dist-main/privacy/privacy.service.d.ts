import { type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
export type PrivacyRequest = {
    id: string;
    kind: string;
    status: string;
    customer: string;
    at: string;
};
export type SessionRow = {
    id: string;
    kind: 'staff' | 'customer' | 'rider' | 'device';
    who: string;
    role: string | null;
    device: string | null;
    at: string;
};
export type FlaggedPayment = {
    id: string;
    customer: string;
    kind: 'REFUND' | 'TOPUP';
    reason: string;
    amount: number;
    at: string;
};
export type CustomerExport = {
    name: string;
    phone: string;
    language: string;
    status: string;
    addresses: {
        label: string;
        text: string;
    }[];
    subscriptions: {
        status: string;
        qtyPerDay: number;
        slot: string;
    }[];
    balance: number | null;
};
export type PrivacyDecision = {
    id: string;
    status: 'DONE' | 'REJECTED';
};
export declare class PrivacyService implements OnModuleInit {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    onModuleInit(): Promise<void>;
    requests(): Promise<PrivacyRequest[]>;
    decide(id: string, body: unknown): Promise<PrivacyDecision>;
    /** The customer's copy of their data. The read is logged here, because the audit log only follows writes and must not hold the copy. */
    download(id: string, actorId: string): Promise<CustomerExport>;
    /** Refunds and top-ups the fraud checks noted. They hold no money; staff look at the account and close them. */
    flags(): Promise<FlaggedPayment[]>;
    private refundAmount;
    private hourOfTopUps;
    sessions(): Promise<SessionRow[]>;
    revoke(id: string, body: unknown): Promise<{
        id: string;
    }>;
    private exportOf;
    private removeCustomer;
    private sealColumn;
}
//# sourceMappingURL=privacy.service.d.ts.map