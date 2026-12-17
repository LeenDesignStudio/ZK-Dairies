export type LedgerDraftType = 'DELIVERY_CHARGE' | 'CREDIT';
export type LedgerDraft = {
    amount: number;
    type: LedgerDraftType;
    key: string;
};
export type TimedEntry = {
    amount: number;
    at: number;
};
export declare function graceMs(days: number): number;
/** Lowest balance a debit may leave. Pay-later uses the credit limit. */
export declare function balanceFloor(input: {
    minBalance: number;
    zoneMinBalance: number;
    creditLimit: number;
}): number;
/** Subscriptions pause here. A positive minimum balance does not move this line. */
export declare function pauseLine(creditLimit: number): number;
export declare function decidePost(input: {
    balance: number;
    amount: number;
    floor: number;
}): {
    ok: true;
    balance: number;
} | {
    ok: false;
};
/** When the running balance last crossed down to the pause line. `opening` is the balance before these entries. */
export declare function lowSince(entries: readonly TimedEntry[], line: number, opening?: number): number | null;
export declare function shouldPause(since: number | null, now: number, grace: number): boolean;
export declare function crossedBelow(previous: number, next: number, line: number): boolean;
/** A customer who set up automatic top-up picks their own low line. Everyone else uses the business setting. */
export declare function alertLine(wallet: {
    autoTopUp: boolean;
    autoTopUpBelow?: number | null;
} | null, businessLine: number): number;
export declare function netCharged(entries: readonly {
    amount: number;
}[]): number;
export declare function deliveryDrafts(input: {
    deliveryId: string;
    status: 'DELIVERED' | 'FAILED' | 'MISSED';
    plannedQty: number;
    deliveredQty: number;
    unitPrice: number;
    netCharged: number;
}): LedgerDraft[];
//# sourceMappingURL=rules.d.ts.map