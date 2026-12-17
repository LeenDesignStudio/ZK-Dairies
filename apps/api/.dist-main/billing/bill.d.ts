export type BillDelivery = {
    date: string;
    qty: number;
    status: string;
    unitPrice: number;
    productId: string;
    productName: string;
    productUnit: string;
};
export type BillAdjustment = {
    id: string;
    type: 'CREDIT' | 'DEBIT';
    amount: number;
    reason: string;
};
export type BillLine = {
    productId: string | null;
    description: string;
    qty: number;
    unitPrice: number;
    amount: number;
    adjustmentId: string | null;
};
export type Bill = {
    lines: BillLine[];
    total: number;
    carryForward: number;
};
export type BillingMode = 'INVOICE' | 'WALLET';
export type WeekStop = BillDelivery & {
    id: string;
};
export type WeekCharge = {
    deliveryId: string;
    amount: number;
};
export type WeekInput = {
    mode: BillingMode;
    stops: readonly WeekStop[];
    charges: readonly WeekCharge[];
    adjustments: readonly BillAdjustment[];
    carryForward: number;
    alreadyIssued: boolean;
    alreadyStated: boolean;
};
export type StatementLine = {
    deliveryId: string;
    description: string;
    amount: number;
};
export type WeekOutcome = {
    kind: 'INVOICE';
    bill: Bill;
} | {
    kind: 'STATEMENT';
    lines: StatementLine[];
    total: number;
} | {
    kind: 'SKIP';
    reason: 'duplicate' | 'empty';
};
/** Net paisa taken from the wallet for each delivery. A credit reduces the charge. */
export declare function chargesByDelivery(entries: readonly {
    refId: string | null;
    amount: number;
}[]): WeekCharge[];
/**
 * Wallet customers get a ledger statement and no payable invoice.
 * Invoice customers are billed for delivered stops that were not already charged to a wallet.
 */
export declare function settleWeek(input: WeekInput): WeekOutcome;
/** Monday–Sunday that finished before the billing date. */
export declare function previousWeek(billingDate: string): {
    start: string;
    end: string;
};
/**
 * One line per delivered stop at the price captured that day.
 * Skipped, missed and failed stops are left out. An invoice that already
 * exists for the week is not built again.
 */
export declare function buildBill(input: {
    deliveries: readonly BillDelivery[];
    adjustments: readonly BillAdjustment[];
    carryForward: number;
    alreadyIssued: boolean;
}): Bill | null;
//# sourceMappingURL=bill.d.ts.map