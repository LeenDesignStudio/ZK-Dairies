export type LedgerDraftType = 'DELIVERY_CHARGE' | 'CREDIT';

export type LedgerDraft = {
  amount: number;
  type: LedgerDraftType;
  key: string;
};

export type TimedEntry = { amount: number; at: number };

const DAY_MS = 24 * 60 * 60 * 1000;

export function graceMs(days: number): number {
  return days * DAY_MS;
}

/** Lowest balance a debit may leave. Pay-later uses the credit limit. */
export function balanceFloor(input: { minBalance: number; zoneMinBalance: number; creditLimit: number }): number {
  if (input.creditLimit > 0) {
    return -input.creditLimit;
  }
  if (input.minBalance > 0) {
    return input.minBalance;
  }
  return input.zoneMinBalance > 0 ? input.zoneMinBalance : 0;
}

/** Subscriptions pause here. A positive minimum balance does not move this line. */
export function pauseLine(creditLimit: number): number {
  return creditLimit > 0 ? -creditLimit : 0;
}

export function decidePost(input: { balance: number; amount: number; floor: number }): { ok: true; balance: number } | { ok: false } {
  const next = input.balance + input.amount;
  if (input.amount < 0 && next < input.floor) {
    return { ok: false };
  }
  return { ok: true, balance: next };
}

/** When the running balance last crossed down to the pause line. `opening` is the balance before these entries. */
export function lowSince(entries: readonly TimedEntry[], line: number, opening = 0): number | null {
  let balance = opening;
  let since: number | null = null;
  const ordered = [...entries].sort((left, right) => left.at - right.at);
  for (const entry of ordered) {
    const next = balance + entry.amount;
    if ((balance > line && next <= line) || (balance === line && next < line)) {
      since = entry.at;
    } else if (next > line) {
      since = null;
    }
    balance = next;
  }
  return since;
}

export function shouldPause(since: number | null, now: number, grace: number): boolean {
  return since !== null && now - since >= grace;
}

export function crossedBelow(previous: number, next: number, line: number): boolean {
  return previous >= line && next < line;
}

/** A customer who set up automatic top-up picks their own low line. Everyone else uses the business setting. */
export function alertLine(wallet: { autoTopUp: boolean; autoTopUpBelow?: number | null } | null, businessLine: number): number {
  return wallet?.autoTopUp && wallet.autoTopUpBelow ? wallet.autoTopUpBelow : businessLine;
}

export function netCharged(entries: readonly { amount: number }[]): number {
  return -entries.reduce((sum, entry) => sum + entry.amount, 0);
}

export function deliveryDrafts(input: {
  deliveryId: string;
  status: 'DELIVERED' | 'FAILED' | 'MISSED';
  plannedQty: number;
  deliveredQty: number;
  unitPrice: number;
  netCharged: number;
  /** Invoice customers pay for delivered stops on the weekly invoice, not from the wallet. */
  onInvoice?: boolean;
}): LedgerDraft[] {
  if (input.status === 'DELIVERED') {
    if (input.onInvoice) {
      return [];
    }
    const billedQty = Math.max(input.plannedQty, input.deliveredQty);
    const charge = billedQty * input.unitPrice;
    const short = Math.max(0, input.plannedQty - input.deliveredQty) * input.unitPrice;
    const drafts: LedgerDraft[] = [];
    if (charge > 0) {
      drafts.push({ amount: -charge, type: 'DELIVERY_CHARGE', key: `delivery:${input.deliveryId}` });
    }
    if (short > 0) {
      drafts.push({ amount: short, type: 'CREDIT', key: `delivery-short:${input.deliveryId}` });
    }
    return drafts;
  }
  if (input.netCharged > 0) {
    return [{ amount: input.netCharged, type: 'CREDIT', key: `delivery-credit:${input.deliveryId}` }];
  }
  return [];
}
