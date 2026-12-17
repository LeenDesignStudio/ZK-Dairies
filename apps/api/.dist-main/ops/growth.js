const DAY_MS = 24 * 60 * 60 * 1000;
/** The plan's status at a moment. Null before it existed. A plan with no change log is read by its status now. */
export function statusAt(plan, at) {
    if (plan.createdAt > at) {
        return null;
    }
    const before = plan.changes.filter((change) => change.at <= at).sort((left, right) => right.at.getTime() - left.at.getTime());
    return before[0]?.status ?? (plan.changes.length === 0 ? plan.status : 'ACTIVE');
}
/** Customers with at least one running plan at a moment. */
export function activeAt(plans, at) {
    return new Set(plans.filter((plan) => statusAt(plan, at) === 'ACTIVE').map((plan) => plan.customerId));
}
/** Percent of the customers active at the start who had no plan left at the end. Paused customers have not left. */
export function churn(plans, from, to) {
    const start = activeAt(plans, from);
    if (start.size === 0) {
        return null;
    }
    const staying = new Set(plans.filter((plan) => ['ACTIVE', 'PAUSED'].includes(statusAt(plan, to) ?? '')).map((plan) => plan.customerId));
    const left = [...start].filter((id) => !staying.has(id)).length;
    return percent(left, start.size);
}
export function percent(part, whole) {
    return whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;
}
/** ISO week number of a business date. Weeks start on Monday. */
export function isoWeek(iso) {
    const date = new Date(`${iso}T00:00:00.000Z`);
    const thursday = new Date(date.getTime() + (4 - (date.getUTCDay() || 7)) * DAY_MS);
    const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    return Math.ceil(((thursday.getTime() - yearStart) / DAY_MS + 1) / 7);
}
export function mondayOf(iso) {
    const date = new Date(`${iso}T00:00:00.000Z`);
    return new Date(date.getTime() - ((date.getUTCDay() || 7) - 1) * DAY_MS).toISOString().slice(0, 10);
}
/** The last `count` weeks up to `today`, with customers who started and customers who paused in each. */
export function weekly(plans, today, count, dayOf) {
    const first = new Map();
    for (const plan of plans) {
        const known = first.get(plan.customerId);
        if (!known || plan.createdAt < known) {
            first.set(plan.customerId, plan.createdAt);
        }
    }
    const pausedIn = new Map();
    for (const plan of plans) {
        for (const change of plan.changes.filter((row) => row.status === 'PAUSED')) {
            const week = mondayOf(dayOf(change.at));
            pausedIn.set(week, (pausedIn.get(week) ?? new Set()).add(plan.customerId));
        }
    }
    const starts = [...first.values()].map((at) => mondayOf(dayOf(at)));
    const last = new Date(`${mondayOf(today)}T00:00:00.000Z`).getTime();
    return Array.from({ length: count }, (_, index) => {
        const from = new Date(last - (count - 1 - index) * 7 * DAY_MS).toISOString().slice(0, 10);
        return { week: isoWeek(from), from, added: starts.filter((week) => week === from).length, paused: pausedIn.get(from)?.size ?? 0 };
    });
}
const LONGEST_STOP_MS = 30 * 60 * 1000;
/** Average seconds between one finished stop and the next on the same day. A longer gap is a break, not a stop. */
export function stopSeconds(stops) {
    const ordered = [...stops].sort((left, right) => left.at - right.at);
    const previous = new Map();
    const totals = new Map();
    for (const stop of ordered) {
        const key = `${stop.riderId}|${stop.date}`;
        const before = previous.get(key);
        previous.set(key, stop.at);
        if (before === undefined || stop.at - before > LONGEST_STOP_MS) {
            continue;
        }
        const total = totals.get(stop.riderId) ?? { sum: 0, count: 0 };
        totals.set(stop.riderId, { sum: total.sum + stop.at - before, count: total.count + 1 });
    }
    return new Map([...totals].map(([id, total]) => [id, Math.round(total.sum / total.count / 1000)]));
}
//# sourceMappingURL=growth.js.map