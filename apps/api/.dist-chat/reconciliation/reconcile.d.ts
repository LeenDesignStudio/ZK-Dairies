/** Handed cash minus the cash the rider was expected to collect. */
export declare function cashVariance(expected: number, handed: number): number;
/** True when the three cash figures are not the same number. */
export declare function needsExplanation(expected: number, collected: number, handed: number): boolean;
/** A variance can be closed only with both a reason and a note. */
export declare function closeAllowed(input: {
    expected: number;
    collected: number;
    handed: number;
    reason: string;
    note: string;
}): boolean;
/** A closed day can be changed only by an operations manager. */
export declare function closedDayEditable(roles: readonly string[]): boolean;
/** Pouches loaded out that were neither delivered nor returned. */
export declare function stockGap(loaded: number, delivered: number, returned: number): number;
/** Customers with a confirmed bank or other payment are not collected in cash. */
export declare function paysCash(methods: readonly string[]): boolean;
//# sourceMappingURL=reconcile.d.ts.map