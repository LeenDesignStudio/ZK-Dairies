/** A third confirmed top-up in the same hour is reviewed. The money still posts. */
export declare function topUpReview(confirmedInTheLastHour: number): string | null;
/** A refund asked within a week of a promo is reviewed. The approval still stands. */
export declare function refundReview(promoInTheLastWeek: boolean): string | null;
/** One device cannot collect the same promo for two customers. */
export declare function promoBlocked(sharedDeviceAlreadyRedeemed: boolean): boolean;
/** "Chrome · Windows" from a browser's own description. */
export declare function deviceName(userAgent: string | null): string | null;
//# sourceMappingURL=rules.d.ts.map