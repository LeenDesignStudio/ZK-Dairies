export type StockKind = 'IN' | 'OUT_TO_ROUTE' | 'RETURN' | 'WASTE';

export type StockRow = {
  productId: string;
  name: string;
  unit: string;
  type: StockKind;
  qty: number;
  date: string;
};

export type StockTotal = {
  productId: string;
  name: string;
  unit: string;
  received: number;
  loadOut: number;
  returned: number;
  waste: number;
  onHand: number;
  loadOutOnDate: number;
};

/** On hand at the end of `asOf`: received − loaded out + returned − waste. */
export function stockOnHand(rows: readonly StockRow[], asOf: string): StockTotal[] {
  const totals = new Map<string, StockTotal>();
  for (const row of rows) {
    if (row.date > asOf || row.qty <= 0) {
      continue;
    }
    const current = totals.get(row.productId) ?? {
      productId: row.productId,
      name: row.name,
      unit: row.unit,
      received: 0,
      loadOut: 0,
      returned: 0,
      waste: 0,
      onHand: 0,
      loadOutOnDate: 0,
    };
    if (row.type === 'IN') {
      current.received += row.qty;
    } else if (row.type === 'OUT_TO_ROUTE') {
      current.loadOut += row.qty;
      if (row.date === asOf) {
        current.loadOutOnDate += row.qty;
      }
    } else if (row.type === 'RETURN') {
      current.returned += row.qty;
    } else {
      current.waste += row.qty;
    }
    current.onHand = current.received - current.loadOut + current.returned - current.waste;
    totals.set(row.productId, current);
  }
  return [...totals.values()].sort((left, right) => left.name.localeCompare(right.name) || left.unit.localeCompare(right.unit));
}

export function loadOutByProduct(rows: readonly { productId: string; qty: number }[]): { productId: string; qty: number }[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.qty <= 0) {
      continue;
    }
    totals.set(row.productId, (totals.get(row.productId) ?? 0) + row.qty);
  }
  return [...totals.entries()]
    .map(([productId, qty]) => ({ productId, qty }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
}

export function addIsoDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type ExpiryBatch = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  received: string;
  expiry: string;
  source: string;
};

export function batchesNearExpiry(
  batches: readonly ExpiryBatch[],
  asOf: string,
  withinDays: number,
): (ExpiryBatch & { expired: boolean })[] {
  const limit = addIsoDays(asOf, withinDays);
  return batches
    .filter((batch) => batch.received <= asOf && batch.expiry <= limit)
    .map((batch) => ({ ...batch, expired: batch.expiry < asOf }))
    .sort((left, right) => left.expiry.localeCompare(right.expiry) || left.name.localeCompare(right.name));
}

/** A reading on the boundary is inside the range. */
export function temperatureAlert(reading: number, min: number, max: number): boolean {
  return reading < min || reading > max;
}

/** Monday of the calendar week that contains `iso`, as a date string. */
export function mondayOf(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  const day = date.getUTCDay();
  const back = day === 0 ? 6 : day - 1;
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}

export function qtyBetween(rows: readonly { type: StockKind; qty: number; date: string }[], type: StockKind, from: string, to: string): number {
  return rows.reduce((sum, row) => (row.type === type && row.qty > 0 && row.date >= from && row.date <= to ? sum + row.qty : sum), 0);
}
