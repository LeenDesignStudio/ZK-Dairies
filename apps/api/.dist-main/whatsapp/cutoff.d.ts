export declare function parseCutoff(value: string): number | null;
export declare function businessMinutes(instant: Date): number;
export declare function addIsoDays(iso: string, days: number): string;
/** First calendar date in Asia/Karachi that is still before the slot cutoff. */
export declare function earliestStartDate(now: Date, cutoff: string): string;
export declare function startDateAllowed(startDate: string, earliest: string): boolean;
/** First delivery date a customer can still change. Before the cutoff, that is tomorrow. */
export declare function earliestChangeDate(now: Date, cutoff: string): string;
//# sourceMappingURL=cutoff.d.ts.map