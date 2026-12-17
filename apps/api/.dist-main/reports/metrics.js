export const REPORTS = [
    'deliveries',
    'subscribers',
    'revenue',
    'aging',
    'reconciliation',
    'stock',
    'tickets',
    'wallets',
    'topups',
    'credits',
    'cohorts',
    'demand',
    'performance',
    'products',
    'collections',
];
/** Ledger types that grant credit or record a refund. Top-ups stay on their own report. */
export const CREDIT_TYPES = ['CREDIT', 'REFUND', 'PROMO', 'REFERRAL', 'CASHBACK', 'LOYALTY', 'DEPOSIT', 'ADJUSTMENT'];
/** A skipped stop was not asked for, so it is not demand. */
export const DEMAND_EXCLUDED = 'SKIPPED';
/** Morning is on time before 12:00 Karachi. Evening is on time before 21:00. The minute itself is late. */
const MORNING_END_MINUTES = 12 * 60;
const EVENING_END_MINUTES = 21 * 60;
const BUCKETS = ['0-7', '8-14', '15-30', '30+'];
export function isReportName(value) {
    return REPORTS.includes(value);
}
export function nextDay(iso) {
    const date = new Date(`${iso}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
}
/** One total per business date in the range. Dates outside the range are left out. */
export function dailyAmounts(entries, from, to) {
    const totals = new Map();
    for (let date = from; date <= to; date = nextDay(date)) {
        totals.set(date, 0);
    }
    for (const entry of entries) {
        if (!totals.has(entry.date)) {
            continue;
        }
        totals.set(entry.date, (totals.get(entry.date) ?? 0) + entry.amount);
    }
    return [...totals.entries()].map(([date, amount]) => ({ date, amount }));
}
export function spanDays(from, to) {
    const start = Date.parse(`${from}T00:00:00.000Z`);
    const end = Date.parse(`${to}T00:00:00.000Z`);
    return Math.round((end - start) / 86_400_000);
}
/** Inclusive business dates, plus Karachi midnight bounds for timestamps. */
export function rangeBounds(from, to) {
    return {
        start: new Date(`${from}T00:00:00+05:00`),
        end: new Date(`${nextDay(to)}T00:00:00+05:00`),
        fromDate: new Date(`${from}T00:00:00.000Z`),
        toDate: new Date(`${to}T00:00:00.000Z`),
    };
}
export function deliveryLines(rows) {
    const lines = new Map();
    for (const row of rows) {
        const key = `${row.zone}\u0000${row.slot}\u0000${row.rider}`;
        const line = lines.get(key) ?? { zone: row.zone, slot: row.slot, rider: row.rider, delivered: 0, failed: 0, missed: 0 };
        if (row.status === 'DELIVERED') {
            line.delivered += row.count;
        }
        else if (row.status === 'FAILED') {
            line.failed += row.count;
        }
        else {
            line.missed += row.count;
        }
        lines.set(key, line);
    }
    return [...lines.values()];
}
/** 0–7, 8–14 and 15–30 are inclusive. Day 31 and later is 30+. */
export function ageBucket(days) {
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
export function aging(invoices) {
    const totals = new Map(BUCKETS.map((bucket) => [bucket, { bucket, count: 0, amount: 0 }]));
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
export function averageHours(spans) {
    if (spans.length === 0) {
        return null;
    }
    const total = spans.reduce((sum, span) => sum + (Date.parse(span.updatedAt) - Date.parse(span.createdAt)), 0);
    return Math.round((total / spans.length / 3_600_000) * 10) / 10;
}
export function stockLines(rows) {
    const lines = new Map();
    for (const row of rows) {
        const line = lines.get(row.product) ?? { product: row.product, received: 0, loaded: 0, returned: 0, waste: 0 };
        if (row.type === 'IN') {
            line.received += row.qty;
        }
        else if (row.type === 'OUT_TO_ROUTE') {
            line.loaded += row.qty;
        }
        else if (row.type === 'RETURN') {
            line.returned += row.qty;
        }
        else {
            line.waste += row.qty;
        }
        lines.set(row.product, line);
    }
    return [...lines.values()];
}
export function ticketLines(opened, resolved) {
    const lines = new Map();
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
function balanceKind(balance) {
    if (balance > 0) {
        return 'positive';
    }
    if (balance < 0) {
        return 'negative';
    }
    return 'zero';
}
export function walletBalances(rows) {
    const totals = {
        positive: { count: 0, amount: 0 },
        negative: { count: 0, amount: 0 },
        zero: { count: 0, amount: 0 },
    };
    for (const row of rows) {
        const kind = balanceKind(row.balance);
        totals[kind].count += 1;
        totals[kind].amount += row.balance;
    }
    return ['positive', 'negative', 'zero'].map((kind) => ({ kind, count: totals[kind].count, amount: totals[kind].amount }));
}
export function methodTotals(rows) {
    const lines = new Map();
    for (const row of rows) {
        const line = lines.get(row.method) ?? { method: row.method, count: 0, amount: 0 };
        line.count += row.count;
        line.amount += row.amount;
        lines.set(row.method, line);
    }
    return [...lines.values()].sort((left, right) => left.method.localeCompare(right.method));
}
export function creditLines(rows) {
    const totals = new Map(CREDIT_TYPES.map((type) => [type, { type, count: 0, amount: 0 }]));
    for (const row of rows) {
        const line = totals.get(row.type);
        if (!line) {
            continue;
        }
        line.count += row.count;
        line.amount += row.amount;
    }
    return CREDIT_TYPES.map((type) => totals.get(type) ?? { type, count: 0, amount: 0 });
}
/** Retained is the share still active. A paused subscription is not retained. */
export function cohortLines(rows) {
    const lines = new Map();
    for (const row of rows) {
        const line = lines.get(row.month) ?? { cohort: row.month, started: 0, active: 0, cancelled: 0 };
        line.started += 1;
        if (row.status === 'ACTIVE') {
            line.active += 1;
        }
        if (row.status === 'CANCELLED') {
            line.cancelled += 1;
        }
        lines.set(row.month, line);
    }
    return [...lines.values()]
        .sort((left, right) => left.cohort.localeCompare(right.cohort))
        .map((line) => ({
        ...line,
        retained: line.started === 0 ? 0 : Math.round((line.active / line.started) * 1000) / 10,
    }));
}
export function demandLines(rows) {
    const lines = new Map();
    for (const row of rows) {
        const key = `${row.zone}\u0000${row.slot}`;
        const line = lines.get(key) ?? { zone: row.zone, slot: row.slot, demand: 0, delivered: 0 };
        line.demand += row.qty;
        line.delivered += row.delivered;
        lines.set(key, line);
    }
    return [...lines.values()];
}
function karachiParts(iso) {
    const shifted = new Date(Date.parse(iso) + 5 * 60 * 60 * 1000);
    return {
        day: shifted.toISOString().slice(0, 10),
        minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    };
}
export function deliveredOnTime(slot, completedAt, deliveryDate) {
    const clock = karachiParts(completedAt);
    if (clock.day !== deliveryDate) {
        return false;
    }
    const end = slot === 'EVENING' ? EVENING_END_MINUTES : MORNING_END_MINUTES;
    return clock.minutes < end;
}
export function riderLines(rows) {
    const lines = new Map();
    for (const row of rows) {
        const line = lines.get(row.rider) ?? { rider: row.rider, completed: 0, onTime: 0, rated: 0, stars: 0, timed: 0, minutes: 0 };
        if (row.status === 'DELIVERED') {
            line.completed += 1;
            if (row.completedAt !== null) {
                line.timed += 1;
                line.minutes += karachiParts(row.completedAt).minutes;
                if (deliveredOnTime(row.slot, row.completedAt, row.date)) {
                    line.onTime += 1;
                }
            }
            if (row.stars !== null) {
                line.rated += 1;
                line.stars += row.stars;
            }
        }
        lines.set(row.rider, line);
    }
    return [...lines.values()].map((line) => ({
        rider: line.rider,
        completed: line.completed,
        onTime: line.completed === 0 ? null : Math.round((line.onTime / line.completed) * 1000) / 10,
        rating: line.rated === 0 ? null : Math.round((line.stars / line.rated) * 10) / 10,
        minutes: line.timed === 0 ? null : Math.round((line.minutes / line.timed) * 10) / 10,
    }));
}
export function productSales(rows) {
    const lines = new Map();
    for (const row of rows) {
        const addon = row.addon ? 'yes' : 'no';
        const key = `${row.product}\u0000${addon}`;
        const line = lines.get(key) ?? { product: row.product, addon, qty: 0, amount: 0 };
        line.qty += row.qty;
        line.amount += row.amount;
        lines.set(key, line);
    }
    return [...lines.values()];
}
//# sourceMappingURL=metrics.js.map