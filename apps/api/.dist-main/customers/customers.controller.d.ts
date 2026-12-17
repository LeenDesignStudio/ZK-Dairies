import { PrismaClient } from '@zk/db';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import { AccountsService } from './accounts.service.js';
import { ImportService, type ImportReport } from './import.service.js';
import { LeadsService, type LeadRow } from './leads.service.js';
import { CustomerListService } from './list.service.js';
export declare class CustomersController {
    private readonly prisma;
    private readonly imports;
    private readonly people;
    private readonly accounts;
    private readonly leads;
    constructor(prisma: PrismaClient, imports: ImportService, people: CustomerListService, accounts: AccountsService, leads: LeadsService);
    importCustomers(body: unknown): Promise<ImportReport>;
    list(query: unknown): ReturnType<CustomerListService['page']>;
    add(body: unknown): Promise<{
        id: string;
    }>;
    options(): ReturnType<AccountsService['options']>;
    leadList(): ReturnType<LeadsService['list']>;
    leadExport(): Promise<{
        csv: string;
    }>;
    leadStatus(id: string, body: unknown, request: WriteRequest): Promise<LeadRow>;
    leadConvert(id: string, body: unknown): Promise<{
        id: string;
        customerId: string;
    }>;
    exportCustomers(): Promise<{
        csv: string;
    }>;
    profile(id: string): Promise<Profile>;
}
type Profile = {
    id: string;
    name: string;
    phone: string;
    language: string;
    status: string;
    balancePaisa: number;
    handoff: string;
    windowOpen: boolean;
    conversationId: string | null;
    whatsapp: boolean;
    since: string;
    counts: {
        delivered: number;
        missed: number;
        pausedDays: number;
    };
    addresses: {
        id: string;
        label: string;
        text: string;
        zone: string;
        instructions: string;
    }[];
    subscriptions: {
        id: string;
        product: string;
        qtyPerDay: number;
        slot: string;
        status: string;
        startDate: string;
        pauses: {
            from: string;
            to: string;
        }[];
        changes: {
            id: string;
            qtyPerDay: number;
            slot: string;
            status: string;
            source: string;
            at: string;
        }[];
    }[];
    deliveries: {
        id: string;
        date: string;
        slot: string;
        qty: number;
        status: string;
    }[];
    invoices: {
        id: string;
        periodStart: string;
        periodEnd: string;
        total: number;
        status: string;
    }[];
    payments: {
        id: string;
        amount: number;
        method: string;
        status: string;
        invoiceId: string | null;
        proof: boolean;
        at: string;
    }[];
    tickets: {
        id: string;
        subject: string;
        status: string;
        category: string;
        priority: string;
        assignee: string;
        slaDueAt: string | null;
        overdue: boolean;
        at: string;
        notes: {
            id: string;
            body: string;
            author: string;
            at: string;
            internal: boolean;
        }[];
    }[];
    messages: {
        id: string;
        direction: string;
        body: string;
        at: string;
    }[];
    wallet: {
        id: string;
        balance: number;
        entries: {
            id: string;
            amount: number;
            type: string;
            at: string;
        }[];
    } | null;
    orders: {
        id: string;
        date: string;
        status: string;
        total: number;
    }[];
    ratings: {
        id: string;
        stars: number;
        comment: string;
        at: string;
    }[];
    devices: {
        id: string;
        platform: string;
        at: string;
    }[];
    lastSignIn: string | null;
};
export {};
//# sourceMappingURL=customers.controller.d.ts.map