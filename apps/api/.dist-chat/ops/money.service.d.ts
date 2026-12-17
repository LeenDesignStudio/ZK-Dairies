import { PrismaClient } from '@zk/db';
import type { PaymentGatewaySet } from '../providers/payment-gateway.js';
import { type LedgerLine } from './ledger-lines.js';
import { type SettlementHit, type SettlementStatus } from './rules.js';
export type ApprovalCard = {
    id: string;
    kind: string;
    walletId: string;
    customer: string;
    amount: number;
    reason: string;
    requestedBy: string;
    role: string;
    at: string;
    mine: boolean;
};
export type ConsoleView = {
    balance: number;
    topUps: {
        total: number;
        methods: {
            method: string;
            amount: number;
        }[];
    };
    belowMinimum: number;
    autoPaused: number;
    approvals: ApprovalCard[];
    flagged: {
        id: string;
        customer: string;
        reason: string;
        at: string;
    }[];
    activity: (LedgerLine & {
        customer: string;
    })[];
};
export type LedgerView = {
    id: string;
    customerId: string;
    name: string;
    balance: number;
    minimum: number;
    status: string;
    autoTopUp: {
        amount: number | null;
        below: number | null;
    } | null;
    stats: {
        toppedUp: number;
        spent: number;
        credits: number;
    };
    entries: (LedgerLine & {
        balance: number;
    })[];
};
export type ReconciliationView = {
    date: string;
    ledger: number;
    settled: number;
    unmatched: number;
    pending: number;
    providers: {
        provider: string;
        count: number;
        ledger: number;
        settled: number | null;
        fees: number | null;
        unmatched: number;
        status: SettlementStatus;
    }[];
    open: {
        id: string;
        topUpId: string | null;
        reference: string;
        provider: string;
        customer: string | null;
        amount: number;
        seen: 'LEDGER' | 'FILE' | 'AMOUNT' | 'PENDING';
    }[];
};
export declare class MoneyService {
    private readonly prisma;
    private readonly payments;
    constructor(prisma: PrismaClient, payments: PaymentGatewaySet);
    console(actorId: string, now?: Date): Promise<ConsoleView>;
    ledger(walletId: string, now?: Date): Promise<LedgerView>;
    /** Every entry, oldest first, with the balance after it. Amounts are in paisa. */
    statement(walletId: string): Promise<{
        csv: string;
    }>;
    reconciliation(date: string | undefined, now?: Date): Promise<ReconciliationView>;
    /** Compare a provider's file with the ledger and keep its lines. No wallet is changed. */
    settle(body: unknown, now?: Date): Promise<{
        errors: string[];
        hits: SettlementHit[];
        saved: number;
    }>;
    /** Ask the provider about one top-up. A pending one is settled by the 15-minute job, not here. */
    checkTopUp(id: string): Promise<{
        id: string;
        result: 'PAID' | 'AMOUNT' | 'FAILED' | 'PENDING';
    }>;
    private approvals;
    private activity;
    private topUpsSince;
    private belowMinimum;
    /** Customers whose latest change was the wallet pausing a plan. */
    private autoPaused;
    private sum;
}
//# sourceMappingURL=money.service.d.ts.map