export declare const REPORTS: readonly ["deliveries", "subscribers", "revenue", "aging", "reconciliation", "stock", "tickets", "wallets", "topups", "credits", "cohorts", "demand", "performance", "products", "collections"];
/** Ledger types that grant credit or record a refund. Top-ups stay on their own report. */
export declare const CREDIT_TYPES: readonly ["CREDIT", "REFUND", "PROMO", "REFERRAL", "CASHBACK", "LOYALTY", "DEPOSIT", "ADJUSTMENT"];
/** A skipped stop was not asked for, so it is not demand. */
export declare const DEMAND_EXCLUDED = "SKIPPED";
export type ReportName = (typeof REPORTS)[number];
export type ReportColumn = {
    key: string;
    kind: 'text' | 'money' | 'number';
};
export type ReportRow = Record<string, string | number | null>;
export type ReportTable = {
    columns: ReportColumn[];
    rows: ReportRow[];
    days?: {
        date: string;
        amount: number;
    }[];
};
export type DeliveryCount = {
    zone: string;
    slot: string;
    rider: string;
    status: 'DELIVERED' | 'FAILED' | 'MISSED';
    count: number;
};
export type DeliveryLine = {
    zone: string;
    slot: string;
    rider: string;
    delivered: number;
    failed: number;
    missed: number;
};
declare const BUCKETS: readonly ["0-7", "8-14", "15-30", "30+"];
export type AgeBucket = (typeof BUCKETS)[number];
export declare function isReportName(value: string): value is ReportName;
export declare function nextDay(iso: string): string;
/** One total per business date in the range. Dates outside the range are left out. */
export declare function dailyAmounts(entries: readonly {
    date: string;
    amount: number;
}[], from: string, to: string): {
    date: string;
    amount: number;
}[];
export declare function spanDays(from: string, to: string): number;
/** Inclusive business dates, plus Karachi midnight bounds for timestamps. */
export declare function rangeBounds(from: string, to: string): {
    start: Date;
    end: Date;
    fromDate: Date;
    toDate: Date;
};
export declare function deliveryLines(rows: readonly DeliveryCount[]): DeliveryLine[];
/** 0–7, 8–14 and 15–30 are inclusive. Day 31 and later is 30+. */
export declare function ageBucket(days: number): AgeBucket;
export declare function aging(invoices: readonly {
    days: number;
    remaining: number;
}[]): {
    bucket: AgeBucket;
    count: number;
    amount: number;
}[];
export declare function averageHours(spans: readonly {
    createdAt: string;
    updatedAt: string;
}[]): number | null;
export type StockCount = {
    product: string;
    type: 'IN' | 'OUT_TO_ROUTE' | 'RETURN' | 'WASTE';
    qty: number;
};
export type StockLine = {
    product: string;
    received: number;
    loaded: number;
    returned: number;
    waste: number;
};
export declare function stockLines(rows: readonly StockCount[]): StockLine[];
export type TicketLine = {
    category: string;
    opened: number;
    resolved: number;
    hours: number | null;
};
export declare function ticketLines(opened: readonly {
    category: string;
    count: number;
}[], resolved: readonly {
    category: string;
    createdAt: string;
    updatedAt: string;
}[]): TicketLine[];
export type BalanceKind = 'positive' | 'negative' | 'zero';
export declare function walletBalances(rows: readonly {
    balance: number;
}[]): {
    kind: BalanceKind;
    count: number;
    amount: number;
}[];
export declare function methodTotals(rows: readonly {
    method: string;
    count: number;
    amount: number;
}[]): {
    method: string;
    count: number;
    amount: number;
}[];
export declare function creditLines(rows: readonly {
    type: string;
    count: number;
    amount: number;
}[]): {
    type: string;
    count: number;
    amount: number;
}[];
export type CohortStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED';
/** Retained is the share still active. A paused subscription is not retained. */
export declare function cohortLines(rows: readonly {
    month: string;
    status: CohortStatus;
}[]): {
    cohort: string;
    started: number;
    active: number;
    cancelled: number;
    retained: number;
}[];
export declare function demandLines(rows: readonly {
    zone: string;
    slot: string;
    qty: number;
    delivered: number;
}[]): {
    zone: string;
    slot: string;
    demand: number;
    delivered: number;
}[];
export declare function deliveredOnTime(slot: string, completedAt: string, deliveryDate: string): boolean;
export type RiderStop = {
    rider: string;
    status: 'DELIVERED' | 'FAILED' | 'MISSED';
    slot: string;
    date: string;
    completedAt: string | null;
    stars: number | null;
};
export declare function riderLines(rows: readonly RiderStop[]): {
    rider: string;
    completed: number;
    onTime: number | null;
    rating: number | null;
    minutes: number | null;
}[];
export declare function productSales(rows: readonly {
    product: string;
    addon: boolean;
    qty: number;
    amount: number;
}[]): {
    product: string;
    addon: 'yes' | 'no';
    qty: number;
    amount: number;
}[];
export {};
//# sourceMappingURL=metrics.d.ts.map