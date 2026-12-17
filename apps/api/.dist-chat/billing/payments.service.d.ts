import { PrismaClient } from '@zk/db';
import type { StorageProvider } from '../providers/types.js';
import { NotifyService } from '../notify/notify.service.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
export type RecordPayment = {
    customerId: string;
    method: 'CASH' | 'BANK_TRANSFER' | 'OTHER';
    amount: number;
    riderId?: string;
    date?: string;
    reference?: string;
    proofBase64?: string;
    contentType?: string;
    invoiceId?: string;
};
export type MoneySummary = {
    payments: {
        id: string;
        name: string;
        method: string;
        amount: number;
        status: string;
        rider: string;
        reference: string;
        at: string;
        proof: boolean;
        invoiceId: string | null;
    }[];
    collections: {
        id: string;
        rider: string;
        date: string;
        amount: number;
    }[];
    riders: {
        id: string;
        name: string;
    }[];
};
export declare class PaymentsService {
    private readonly prisma;
    private readonly storage;
    private readonly outbound;
    private readonly notify?;
    constructor(prisma: PrismaClient, storage: StorageProvider, outbound: WhatsAppOutbound, notify?: NotifyService | undefined);
    summary(): Promise<MoneySummary>;
    record(input: RecordPayment): Promise<{
        ids: string[];
        balance: number;
    }>;
    /** Accept a slip for the amount it claims. Money beyond its invoice goes to the next oldest, then stays as credit. */
    approve(id: string): Promise<{
        id: string;
        status: 'CONFIRMED';
        balance: number;
    }>;
    reject(id: string, reason: string): Promise<{
        id: string;
        status: 'REJECTED';
        told: boolean;
    }>;
    private pending;
    private tellPaid;
    remind(today: string): Promise<{
        reminders: number;
        statements: number;
    }>;
    private balanceOf;
    private proofKey;
    private attachProof;
    private sendTemplate;
    private numberSetting;
}
//# sourceMappingURL=payments.service.d.ts.map