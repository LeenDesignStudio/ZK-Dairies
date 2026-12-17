export const WINDOW_DAYS = 7;
export const MAX_WINDOW_DAYS = 14;
const LOCKED = new Set(['OUT', 'DELIVERED', 'FAILED', 'MISSED']);
export function addIsoDays(iso, days) {
    const [year, month, day] = iso.split('-').map(Number);
    if (!year || !month || !day) {
        throw new Error('Invalid date');
    }
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
export function windowDates(today, days = WINDOW_DAYS) {
    return Array.from({ length: days }, (_, index) => addIsoDays(today, index));
}
function keyOf(subscriptionId, date, slot) {
    return `${subscriptionId}|${date}|${slot}`;
}
export function isoWeekday(iso) {
    return new Date(`${iso}T00:00:00.000Z`).getUTCDay() || 7;
}
export function closedFor(holidays, place) {
    return holidays.some((holiday) => holiday.date === place.date &&
        holiday.slots.includes(place.slot) &&
        (holiday.zoneIds.length === 0 || holiday.zoneIds.includes(place.zoneId)));
}
function covered(subscription, date, holidays) {
    if (subscription.status === 'PAUSED' || closedFor(holidays, { date, slot: subscription.slot, zoneId: subscription.zoneId })) {
        return true;
    }
    return subscription.pauses.some((pause) => date >= pause.fromDate && date <= pause.toDate);
}
/** Deliveries the nightly job should write. Locked rows are left out so they are not overwritten. */
export function planSchedule(input) {
    const dates = new Set(windowDates(input.today, input.windowDays));
    const existing = new Map(input.existing.map((row) => [keyOf(row.subscriptionId, row.date, row.slot), row]));
    const frozen = new Map(input.existing
        .filter((row) => input.frozenBefore !== undefined && row.date < input.frozenBefore && row.status === 'SCHEDULED')
        .map((row) => [`${row.subscriptionId}|${row.date}`, row]));
    const wanted = new Set();
    const planned = [];
    for (const subscription of input.subscriptions) {
        if (subscription.status === 'CANCELLED' || !subscription.zoneSlots.includes(subscription.slot)) {
            continue;
        }
        for (const date of dates) {
            if (date < subscription.startDate || (subscription.days && !subscription.days.includes(isoWeekday(date)))) {
                continue;
            }
            const held = frozen.get(`${subscription.id}|${date}`);
            const slot = held?.slot ?? subscription.slot;
            const key = keyOf(subscription.id, date, slot);
            wanted.add(key);
            const current = existing.get(key);
            if (current && LOCKED.has(current.status)) {
                continue;
            }
            planned.push({
                subscriptionId: subscription.id,
                date,
                slot,
                zoneId: subscription.zoneId,
                qty: held?.qty ?? subscription.dayQty?.get(date) ?? subscription.qtyPerDay,
                status: covered({ ...subscription, slot }, date, input.holidays) ? 'SKIPPED' : 'SCHEDULED',
                riderId: current?.riderId ?? null,
            });
        }
    }
    for (const current of input.existing) {
        if (!dates.has(current.date) || LOCKED.has(current.status)) {
            continue;
        }
        const key = keyOf(current.subscriptionId, current.date, current.slot);
        if (wanted.has(key)) {
            continue;
        }
        planned.push({
            subscriptionId: current.subscriptionId,
            date: current.date,
            slot: current.slot,
            zoneId: current.zoneId,
            qty: current.qty,
            status: 'SKIPPED',
            riderId: current.riderId,
        });
    }
    return planned.sort((a, b) => keyOf(a.subscriptionId, a.date, a.slot).localeCompare(keyOf(b.subscriptionId, b.date, b.slot)));
}
//# sourceMappingURL=plan.js.map