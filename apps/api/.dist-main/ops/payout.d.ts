/** What the rider is paid: delivered stops at the rate, plus the on-time bonus, less deductions. Null when it would go below zero. */
export declare function payoutTotal(input: {
    deliveries: number;
    ratePaisa: number;
    bonus: number;
    deductions: number;
}): number | null;
/** Pay periods are the 1st to the 15th and the 16th to the end of the month. */
export declare function payPeriod(today: string): {
    from: string;
    to: string;
};
//# sourceMappingURL=payout.d.ts.map