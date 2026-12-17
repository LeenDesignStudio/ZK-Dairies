import type { Words } from '@/lib/page';

const REASONS = [
  ['This device is already used by another customer', 'ops.why.device'],
  ['This phone is already used by another customer', 'ops.why.phone'],
  ['A refund followed a promo', 'ops.why.refund'],
  ['Too many rewards in one day', 'ops.why.rewards'],
  ['Several top-ups in one hour', 'ops.why.topups'],
] as const;

/** Why something was flagged, in the person's language. */
export function reasonText(reason: string, words: Words): string {
  const known = REASONS.find(([text]) => text === reason);
  return known ? words.w(known[1]) : reason;
}
