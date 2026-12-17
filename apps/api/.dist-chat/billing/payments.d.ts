export type PaymentSlice = {
    invoiceId: string;
    amount: number;
};
export type Allocation = {
    slices: PaymentSlice[];
    unallocated: number;
};
/** Oldest-first stays the full list. A chosen invoice is the only target. */
export declare function allocationTargets<T extends {
    id: string;
}>(rows: readonly T[], invoiceId: string | undefined): T[] | null;
/** Apply a payment to open invoices in the order given, which the caller sorts oldest first. */
export declare function allocate(amount: number, invoices: readonly {
    id: string;
    remaining: number;
}[]): Allocation;
export declare function daysAfter(issuedOn: string, today: string): number;
/** Reminder offsets that fall on this day, are still unpaid, and have not been sent. */
export declare function dueReminderOffsets(input: {
    issuedOn: string;
    today: string;
    offsets: readonly number[];
    sent: readonly number[];
    balance: number;
}): number[];
export declare function reminderDayList(value: unknown): number[];
export declare function weekStart(today: string): string;
export declare function statementDue(weekday: number, today: string, balance: number, alreadySent: boolean): boolean;
//# sourceMappingURL=payments.d.ts.map