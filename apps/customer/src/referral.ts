import type { SignupReferral } from './client';

/** What the referral discount should take off this basket. The server works it out again when the order is placed. */
export function referralPreview(referral: SignupReferral | null, lines: readonly { productId: string; qty: number; amount: number }[]): number {
  if (!referral?.active) {
    return 0;
  }
  const gross = lines.reduce((sum, line) => sum + line.amount, 0);
  let friend = 0;
  if (referral.welcome?.status === 'WAITING' && referral.friendScope !== 'DELIVERY') {
    const rates = new Map(referral.rates.map((rate) => [rate.productId, rate.perUnit]));
    friend = lines.reduce((sum, line) => sum + Math.min(line.qty * (rates.get(line.productId) ?? 0), line.amount), 0);
    friend = referral.friendMax > 0 ? Math.min(friend, referral.friendMax) : friend;
  }
  const mine = referral.waiting > 0 && referral.referrerScope !== 'DELIVERY' ? referral.referrerAmount : 0;
  friend = Math.min(friend, gross);
  return friend + Math.min(mine, gross - friend);
}
