/** A third confirmed top-up in the same hour is reviewed. The money still posts. */
export function topUpReview(confirmedInTheLastHour: number): string | null {
  if (confirmedInTheLastHour >= 3) {
    return 'Too many top-ups in one hour';
  }
  return null;
}

/** A refund asked within a week of a promo is reviewed. The approval still stands. */
export function refundReview(promoInTheLastWeek: boolean): string | null {
  if (promoInTheLastWeek) {
    return 'A refund was asked after a promo';
  }
  return null;
}

/** One device cannot collect the same promo for two customers. */
export function promoBlocked(sharedDeviceAlreadyRedeemed: boolean): boolean {
  return sharedDeviceAlreadyRedeemed;
}
