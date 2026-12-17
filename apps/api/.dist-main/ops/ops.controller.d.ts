import { type StaffRequest } from './actor.js';
import { AnalyticsService } from './analytics.service.js';
import { CustomerDeskService } from './customer.service.js';
import { MoneyService } from './money.service.js';
import { OpsService } from './ops.service.js';
import { SegmentService } from './segment.service.js';
export declare class OpsController {
    private readonly ops;
    private readonly money;
    private readonly customers;
    private readonly analytics;
    private readonly segments;
    constructor(ops: OpsService, money: MoneyService, customers: CustomerDeskService, analytics: AnalyticsService, segments: SegmentService);
    wallets(q?: string): Promise<{
        id: string;
        customerId: string;
        name: string;
        phone: string;
        balance: number;
        status: string;
    }[]>;
    console(request: StaffRequest): Promise<import("./money.service.js").ConsoleView>;
    wallet(id: string): Promise<{
        id: string;
        customerId: string;
        name: string;
        phone: string;
        balance: number;
        status: string;
        entries: {
            id: string;
            amount: number;
            type: string;
            createdBy: string | null;
            approvalId: string | null;
            at: string;
        }[];
        refunds: {
            id: string;
            amount: number;
            status: string;
            reason: string;
            dispute: boolean;
        }[];
        approvals: {
            id: string;
            kind: string;
            status: string;
            amount: number | null;
            reason: string;
            requestedBy: string;
            decidedBy: string | null;
        }[];
    }>;
    ledger(id: string): Promise<import("./money.service.js").LedgerView>;
    statement(id: string): Promise<{
        csv: string;
    }>;
    adjustment(id: string, body: unknown, request: StaffRequest): Promise<{
        id: string;
        status: string;
    }>;
    refund(id: string, body: unknown, request: StaffRequest): Promise<{
        id: string;
        status: string;
    }>;
    decide(id: string, body: unknown, request: StaffRequest): Promise<{
        id: string;
        status: string;
        note?: string;
    }>;
    reconciliation(date?: string): Promise<import("./money.service.js").ReconciliationView>;
    settle(body: unknown): Promise<{
        errors: string[];
        hits: import("./rules.js").SettlementHit[];
        saved: number;
    }>;
    checkTopUp(id: string): Promise<{
        id: string;
        result: "PAID" | "AMOUNT" | "FAILED" | "PENDING";
    }>;
    customer(id: string): Promise<import("./customer.service.js").Customer360>;
    editCustomer(id: string, body: unknown): Promise<{
        id: string;
    }>;
    pauseCustomer(id: string, body: unknown): Promise<{
        plans: number;
    }>;
    resumeCustomer(id: string): Promise<{
        plans: number;
    }>;
    analyticsView(from?: string, to?: string): Promise<import("./analytics.service.js").Analytics>;
    segmentList(): Promise<import("./segment.service.js").SegmentRow[]>;
    segmentCount(rules?: string): Promise<{
        customers: number;
    }>;
    addSegment(body: unknown): Promise<{
        id: string;
    }>;
    editSegment(id: string, body: unknown): Promise<{
        id: string;
    }>;
    removeSegment(id: string): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=ops.controller.d.ts.map