export declare const CATEGORIES: readonly ["MISSED_DELIVERY", "QUALITY", "BILLING", "RIDER", "ADDRESS", "DELIVERY", "COMPLAINT", "OTHER"];
export declare const PRIORITIES: readonly ["LOW", "NORMAL", "HIGH"];
export declare const STATUSES: readonly ["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"];
export type TicketCategory = (typeof CATEGORIES)[number];
export type TicketPriority = (typeof PRIORITIES)[number];
export type TicketStatus = (typeof STATUSES)[number];
export declare const DONE: readonly TicketStatus[];
type StatRow = {
    status: TicketStatus;
    createdAt: Date;
    updatedAt: Date;
    slaDueAt: Date | null;
};
/** A finished ticket is not edited again, so its last update is when it was resolved. */
export declare function ticketStats(rows: readonly StatRow[], now: Date, dayStart: Date): {
    open: number;
    breaching: number;
    resolvedToday: number;
    averageMinutes: number | null;
};
/** After a staff answer the ticket waits for the customer, unless staff say it does not. */
export declare function statusAfterReply(status: TicketStatus, wait: boolean): TicketStatus;
export {};
//# sourceMappingURL=tickets.d.ts.map