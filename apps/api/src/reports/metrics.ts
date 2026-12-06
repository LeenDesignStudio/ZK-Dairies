export const REPORTS = ['deliveries', 'subscribers', 'revenue', 'aging', 'reconciliation', 'stock', 'tickets'] as const;

export type ReportName = (typeof REPORTS)[number];

export type ReportColumn = { key: string; kind: 'text' | 'money' | 'number' };

export type ReportRow = Record<string, string | number | null>;

export type ReportTable = { columns: ReportColumn[]; rows: ReportRow[] };

export type DeliveryCount = {
  zone: string;
  slot: string;
  rider: string;
  status: 'DELIVERED' | 'FAILED' | 'MISSED';
  count: number;
};

export type DeliveryLine = {
  zone: string;
  slot: string;
  rider: string;
  delivered: number;
  failed: number;
  missed: number;
};

const BUCKETS = ['0-7', '8-14', '15-30', '30+'] as const;

export type AgeBucket = (typeof BUCKETS)[number];

export function isReportName(value: string): value is ReportName {
  return (REPORTS as readonly string[]).includes(value);
}

export function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function spanDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((end - start) / 86_400_000);
}

/** Inclusive business dates, plus Karachi midnight bounds for timestamps. */
export function rangeBounds(from: string, to: string): { start: Date; end: Date; fromDate: Date; toDate: Date } {
  return {
    start: new Date(`${from}T00:00:00+05:00`),
    end: new Date(`${nextDay(to)}T00:00:00+05:00`),
    fromDate: new Date(`${from}T00:00:00.000Z`),
    toDate: new Date(`${to}T00:00:00.000Z`),
  };
}

export function deliveryLines(rows: readonly DeliveryCount[]): DeliveryLine[] {
  const lines = new Map<string, DeliveryLine>();
  for (const row of rows) {
    const key = `${row.zone}\u0000${row.slot}\u0000${row.rider}`;
    const line = lines.get(key) ?? { zone: row.zone, slot: row.slot, rider: row.rider, delivered: 0, failed: 0, missed: 0 };
    if (row.status === 'DELIVERED') {
      line.delivered += row.count;
    } else if (row.status === 'FAILED') {
      line.failed += row.count;
    } else {
      line.missed += row.count;
    }
    lines.set(key, line);
  }
  return [...lines.values()];
}

/** 0–7, 8–14 and 15–30 are inclusive. Day 31 and later is 30+. */
export function ageBucket(days: number): AgeBucket {
  if (days <= 7) {
    return '0-7';
  }
  if (days <= 14) {
    return '8-14';
  }
  if (days <= 30) {
    return '15-30';
  }
  return '30+';
}

export function aging(invoices: readonly { days: number; remaining: number }[]): { bucket: AgeBucket; count: number; amount: number }[] {
  const totals = new Map<AgeBucket, { bucket: AgeBucket; count: number; amount: number }>(
    BUCKETS.map((bucket) => [bucket, { bucket, count: 0, amount: 0 }]),
  );
  for (const invoice of invoices) {
    if (invoice.remaining <= 0) {
      continue;
    }
    const row = totals.get(ageBucket(invoice.days));
    if (!row) {
      continue;
    }
    row.count += 1;
    row.amount += invoice.remaining;
  }
  return BUCKETS.map((bucket) => totals.get(bucket) ?? { bucket, count: 0, amount: 0 });
}

export function averageHours(spans: readonly { createdAt: string; updatedAt: string }[]): number | null {
  if (spans.length === 0) {
    return null;
  }
  const total = spans.reduce((sum, span) => sum + (Date.parse(span.updatedAt) - Date.parse(span.createdAt)), 0);
  return Math.round((total / spans.length / 3_600_000) * 10) / 10;
}

export type StockCount = { product: string; type: 'IN' | 'OUT_TO_ROUTE' | 'RETURN' | 'WASTE'; qty: number };

export type StockLine = { product: string; received: number; loaded: number; returned: number; waste: number };

export function stockLines(rows: readonly StockCount[]): StockLine[] {
  const lines = new Map<string, StockLine>();
  for (const row of rows) {
    const line = lines.get(row.product) ?? { product: row.product, received: 0, loaded: 0, returned: 0, waste: 0 };
    if (row.type === 'IN') {
      line.received += row.qty;
    } else if (row.type === 'OUT_TO_ROUTE') {
      line.loaded += row.qty;
    } else if (row.type === 'RETURN') {
      line.returned += row.qty;
    } else {
      line.waste += row.qty;
    }
    lines.set(row.product, line);
  }
  return [...lines.values()];
}

export type TicketLine = { category: string; opened: number; resolved: number; hours: number | null };

export function ticketLines(
  opened: readonly { category: string; count: number }[],
  resolved: readonly { category: string; createdAt: string; updatedAt: string }[],
): TicketLine[] {
  const lines = new Map<string, { opened: number; spans: { createdAt: string; updatedAt: string }[] }>();
  for (const row of opened) {
    const line = lines.get(row.category) ?? { opened: 0, spans: [] };
    line.opened += row.count;
    lines.set(row.category, line);
  }
  for (const row of resolved) {
    const line = lines.get(row.category) ?? { opened: 0, spans: [] };
    line.spans.push(row);
    lines.set(row.category, line);
  }
  return [...lines.entries()].map(([category, line]) => ({
    category,
    opened: line.opened,
    resolved: line.spans.length,
    hours: averageHours(line.spans),
  }));
}
