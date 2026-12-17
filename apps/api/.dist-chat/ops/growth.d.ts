export type PlanHistory = {
    customerId: string;
    createdAt: Date;
    status: string;
    changes: readonly {
        status: string;
        at: Date;
    }[];
};
export type Week = {
    week: number;
    from: string;
    added: number;
    paused: number;
};
/** The plan's status at a moment. Null before it existed. A plan with no change log is read by its status now. */
export declare function statusAt(plan: PlanHistory, at: Date): string | null;
/** Customers with at least one running plan at a moment. */
export declare function activeAt(plans: readonly PlanHistory[], at: Date): Set<string>;
/** Percent of the customers active at the start who had no plan left at the end. Paused customers have not left. */
export declare function churn(plans: readonly PlanHistory[], from: Date, to: Date): number | null;
export declare function percent(part: number, whole: number): number;
/** ISO week number of a business date. Weeks start on Monday. */
export declare function isoWeek(iso: string): number;
export declare function mondayOf(iso: string): string;
/** The last `count` weeks up to `today`, with customers who started and customers who paused in each. */
export declare function weekly(plans: readonly PlanHistory[], today: string, count: number, dayOf: (at: Date) => string): Week[];
export type StopTime = {
    riderId: string;
    date: string;
    at: number;
};
/** Average seconds between one finished stop and the next on the same day. A longer gap is a break, not a stop. */
export declare function stopSeconds(stops: readonly StopTime[]): Map<string, number>;
//# sourceMappingURL=growth.d.ts.map