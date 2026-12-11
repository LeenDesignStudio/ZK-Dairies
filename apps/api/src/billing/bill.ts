export type BillDelivery = {
  date: string;
  qty: number;
  status: string;
  unitPrice: number;
  productId: string;
  productName: string;
  productUnit: string;
};

export type BillAdjustment = {
  id: string;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  reason: string;
};

export type BillLine = {
  productId: string | null;
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
  adjustmentId: string | null;
};

export type Bill = { lines: BillLine[]; total: number; carryForward: number };

export type BillingMode = 'INVOICE' | 'WALLET';

export type WeekStop = BillDelivery & { id: string };

export type WeekCharge = { deliveryId: string; amount: number };

export type WeekInput = {
  mode: BillingMode;
  stops: readonly WeekStop[];
  charges: readonly WeekCharge[];
  adjustments: readonly BillAdjustment[];
  carryForward: number;
  alreadyIssued: boolean;
  alreadyStated: boolean;
};

export type StatementLine = { deliveryId: string; description: string; amount: number };

export type WeekOutcome =
  | { kind: 'INVOICE'; bill: Bill }
  | { kind: 'STATEMENT'; lines: StatementLine[]; total: number }
  | { kind: 'SKIP'; reason: 'duplicate' | 'empty' };

/** Net paisa taken from the wallet for each delivery. A credit reduces the charge. */
export function chargesByDelivery(entries: readonly { refId: string | null; amount: number }[]): WeekCharge[] {
  const sums = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.refId) {
      continue;
    }
    sums.set(entry.refId, (sums.get(entry.refId) ?? 0) + entry.amount);
  }
  const charges: WeekCharge[] = [];
  for (const [deliveryId, sum] of sums) {
    const amount = -sum;
    if (amount > 0) {
      charges.push({ deliveryId, amount });
    }
  }
  return charges;
}

/**
 * Wallet customers get a ledger statement and no payable invoice.
 * Invoice customers are billed for delivered stops that were not already charged to a wallet.
 */
export function settleWeek(input: WeekInput): WeekOutcome {
  if (input.mode === 'WALLET') {
    if (input.alreadyStated) {
      return { kind: 'SKIP', reason: 'duplicate' };
    }
    const stops = new Map(input.stops.map((stop) => [stop.id, stop]));
    const lines: StatementLine[] = [];
    for (const charge of input.charges) {
      const stop = stops.get(charge.deliveryId);
      if (!stop || stop.status !== 'DELIVERED' || charge.amount <= 0) {
        continue;
      }
      lines.push({
        deliveryId: charge.deliveryId,
        description: `${stop.date} ${stop.productName} ${stop.productUnit}`,
        amount: charge.amount,
      });
    }
    if (lines.length === 0) {
      return { kind: 'SKIP', reason: 'empty' };
    }
    return { kind: 'STATEMENT', lines, total: lines.reduce((sum, line) => sum + line.amount, 0) };
  }
  const charged = new Set(input.charges.map((charge) => charge.deliveryId));
  const bill = buildBill({
    deliveries: input.stops.filter((stop) => !charged.has(stop.id)),
    adjustments: input.adjustments,
    carryForward: input.carryForward,
    alreadyIssued: input.alreadyIssued,
  });
  if (!bill) {
    return { kind: 'SKIP', reason: input.alreadyIssued ? 'duplicate' : 'empty' };
  }
  return { kind: 'INVOICE', bill };
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Monday–Sunday that finished before the billing date. */
export function previousWeek(billingDate: string): { start: string; end: string } {
  const [year, month, day] = billingDate.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  const weekday = date.getUTCDay();
  const daysSinceSunday = weekday === 0 ? 7 : weekday;
  const end = addDays(billingDate, -daysSinceSunday);
  return { start: addDays(end, -6), end };
}

/**
 * One line per delivered stop at the price captured that day.
 * Skipped, missed and failed stops are left out. An invoice that already
 * exists for the week is not built again.
 */
export function buildBill(input: {
  deliveries: readonly BillDelivery[];
  adjustments: readonly BillAdjustment[];
  carryForward: number;
  alreadyIssued: boolean;
}): Bill | null {
  if (input.alreadyIssued) {
    return null;
  }
  const lines: BillLine[] = [];
  const delivered = [...input.deliveries].sort((left, right) => left.date.localeCompare(right.date));
  for (const delivery of delivered) {
    if (delivery.status !== 'DELIVERED' || delivery.qty <= 0) {
      continue;
    }
    lines.push({
      productId: delivery.productId,
      description: `${delivery.date} ${delivery.productName} ${delivery.productUnit}`,
      qty: delivery.qty,
      unitPrice: delivery.unitPrice,
      amount: delivery.qty * delivery.unitPrice,
      adjustmentId: null,
    });
  }
  for (const adjustment of input.adjustments) {
    const signed = adjustment.type === 'CREDIT' ? -adjustment.amount : adjustment.amount;
    lines.push({
      productId: null,
      description: adjustment.reason,
      qty: 1,
      unitPrice: signed,
      amount: signed,
      adjustmentId: adjustment.id,
    });
  }
  if (input.carryForward !== 0) {
    lines.push({
      productId: null,
      description: 'Balance brought forward',
      qty: 1,
      unitPrice: input.carryForward,
      amount: input.carryForward,
      adjustmentId: null,
    });
  }
  if (lines.length === 0) {
    return null;
  }
  return {
    lines,
    total: lines.reduce((sum, line) => sum + line.amount, 0),
    carryForward: input.carryForward,
  };
}
