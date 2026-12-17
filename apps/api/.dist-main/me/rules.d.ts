export declare function isoDate(value: string): string | null;
export declare function spanDays(from: string, to: string): number | null;
export declare function validPin(pin: string): boolean;
export declare function validStars(stars: number): boolean;
export declare function orderAmount(lines: readonly {
    qty: number;
    price: number;
}[]): number | null;
export declare function statementCsv(rows: readonly {
    at: string;
    type: string;
    amount: number;
}[]): string;
export declare function asDay(iso: string): Date;
export declare function dayIso(value: Date): string;
export type Cost = {
    price: number;
    qtyPerDay: number;
    days: readonly number[];
};
/** Whole days of milk the balance covers at the customer's current plans. Null when nothing is running. */
export declare function daysOfMilk(balance: number, plans: readonly Cost[]): number | null;
/** First and last day of a `2026-12` month, or null. */
export declare function monthRange(month: string): {
    from: string;
    to: string;
} | null;
/** Midnight in Asia/Karachi at the start of a business date. Pakistan has no daylight saving. */
export declare function dayStart(iso: string): Date;
export type Span = {
    id: string;
    fromDate: string;
    toDate: string;
};
/**
 * What to do with a plan's pauses when the customer resumes from `from`.
 * Past days stay as they were, so the history does not change.
 */
export declare function resumeFrom(pauses: readonly Span[], from: string, before: string): {
    remove: string[];
    shorten: {
        id: string;
        toDate: string;
    }[];
};
//# sourceMappingURL=rules.d.ts.map