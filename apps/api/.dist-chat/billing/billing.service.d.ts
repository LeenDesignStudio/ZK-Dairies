import { PrismaClient } from '@zk/db';
import type { StorageProvider } from '../providers/types.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { type BillingMode } from './bill.js';
export type BillingRun = {
    period: {
        start: string;
        end: string;
    };
    created: number;
    statements: number;
    duplicates: number;
    sent: number;
};
export type BillingPreview = {
    period: {
        start: string;
        end: string;
    };
    invoices: {
        customerId: string;
        name: string;
        lines: number;
        total: number;
        carryForward: number;
    }[];
    total: number;
    statements: number;
    duplicates: number;
};
export type AdjustmentRow = {
    id: string;
    customerId: string;
    name: string;
    type: string;
    amount: number;
    reason: string;
    approved: boolean;
};
export declare class BillingService {
    private readonly prisma;
    private readonly storage;
    private readonly outbound;
    constructor(prisma: PrismaClient, storage: StorageProvider, outbound: WhatsAppOutbound);
    list(): Promise<{
        adjustments: AdjustmentRow[];
        statements: {
            id: string;
            customerId: string;
            name: string;
            periodStart: string;
            periodEnd: string;
            total: number;
        }[];
        schedule: {
            weekday: number;
            hour: number;
            reminderDays: number[];
        };
    }>;
    setMode(customerId: string, mode: BillingMode): Promise<{
        id: string;
        billingMode: BillingMode;
    }>;
    private week;
    /** What a run on this date would write. Nothing is saved or sent. */
    preview(billingDate: string): Promise<BillingPreview>;
    run(billingDate: string, now?: Date): Promise<BillingRun>;
    adjustment(input: {
        customerId: string;
        type: 'CREDIT' | 'DEBIT';
        amount: number;
        reason: string;
    }): Promise<{
        id: string;
    }>;
    approve(id: string): Promise<{
        id: string;
    }>;
    creditNote(input: {
        invoiceId: string;
        amount: number;
        reason: string;
    }, now?: Date): Promise<{
        id: string;
        number: number;
        total: number;
    }>;
    /** Credit notes share the customer and week of the invoice they correct. */
    credited(invoice: {
        customerId: string;
        periodStart: Date;
        periodEnd: Date;
    }): Promise<number>;
    pdf(id: string): Promise<Uint8Array>;
    private settle;
    private billOne;
    /** The weekly_invoice template, in the customer's language when that one is approved. */
    send(invoice: {
        number: number;
        total: number;
    }, customer: {
        name: string;
        phone: string;
        language: 'EN' | 'UR';
    }, now?: Date): Promise<boolean>;
    private document;
}
export declare function documentNumber(kind: string, number: number): string;
//# sourceMappingURL=billing.service.d.ts.map