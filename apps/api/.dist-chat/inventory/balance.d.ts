export type StockKind = 'IN' | 'OUT_TO_ROUTE' | 'RETURN' | 'WASTE';
export type StockRow = {
    productId: string;
    name: string;
    unit: string;
    type: StockKind;
    qty: number;
    date: string;
};
export type StockTotal = {
    productId: string;
    name: string;
    unit: string;
    received: number;
    loadOut: number;
    returned: number;
    waste: number;
    onHand: number;
    loadOutOnDate: number;
};
/** On hand at the end of `asOf`: received − loaded out + returned − waste. */
export declare function stockOnHand(rows: readonly StockRow[], asOf: string): StockTotal[];
export declare function loadOutByProduct(rows: readonly {
    productId: string;
    qty: number;
}[]): {
    productId: string;
    qty: number;
}[];
export declare function addIsoDays(iso: string, days: number): string;
export type ExpiryBatch = {
    id: string;
    name: string;
    unit: string;
    qty: number;
    received: string;
    expiry: string;
    source: string;
};
export declare function batchesNearExpiry(batches: readonly ExpiryBatch[], asOf: string, withinDays: number): (ExpiryBatch & {
    expired: boolean;
})[];
/** A reading on the boundary is inside the range. */
export declare function temperatureAlert(reading: number, min: number, max: number): boolean;
/** Monday of the calendar week that contains `iso`, as a date string. */
export declare function mondayOf(iso: string): string;
export declare function qtyBetween(rows: readonly {
    type: StockKind;
    qty: number;
    date: string;
}[], type: StockKind, from: string, to: string): number;
//# sourceMappingURL=balance.d.ts.map