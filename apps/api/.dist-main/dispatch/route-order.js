function toRadians(value) {
    return (value * Math.PI) / 180;
}
export function distanceKm(from, to) {
    const lat = toRadians(to.lat - from.lat);
    const lng = toRadians(to.lng - from.lng);
    const fromLat = toRadians(from.lat);
    const toLat = toRadians(to.lat);
    const h = Math.sin(lat / 2) ** 2 + Math.cos(fromLat) * Math.cos(toLat) * Math.sin(lng / 2) ** 2;
    return 2 * Math.asin(Math.min(1, Math.sqrt(h))) * 6371;
}
/** Visit the closest remaining stop, starting from the depot. */
export function nearestNeighbour(origin, stops) {
    const remaining = [...stops];
    const order = [];
    let current = origin;
    while (remaining.length > 0) {
        let bestIndex = 0;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let index = 0; index < remaining.length; index += 1) {
            const stop = remaining[index];
            if (!stop) {
                continue;
            }
            const distance = distanceKm(current, stop);
            if (distance < bestDistance) {
                bestIndex = index;
                bestDistance = distance;
            }
        }
        const next = remaining.splice(bestIndex, 1)[0];
        if (!next) {
            break;
        }
        order.push(next.id);
        current = next;
    }
    return order;
}
export function orderStops(origin, stops, optimised) {
    if (!optimised) {
        return nearestNeighbour(origin, stops);
    }
    const ids = new Set(stops.map((stop) => stop.id));
    const complete = optimised.length === stops.length && optimised.every((id) => ids.has(id));
    const unique = new Set(optimised).size === optimised.length;
    if (!complete || !unique) {
        return nearestNeighbour(origin, stops);
    }
    return [...optimised];
}
/** Fill unassigned scheduled deliveries with the lightest rider who covers the zone. */
export function autoAssign(deliveries, riders) {
    const load = new Map();
    for (const rider of riders) {
        load.set(rider.id, 0);
    }
    for (const delivery of deliveries) {
        if (delivery.riderId && load.has(delivery.riderId)) {
            load.set(delivery.riderId, (load.get(delivery.riderId) ?? 0) + delivery.qty);
        }
    }
    const updates = [];
    for (const delivery of deliveries) {
        if (delivery.status !== 'SCHEDULED' || delivery.riderId) {
            continue;
        }
        const candidates = riders
            .filter((rider) => rider.zoneIds.includes(delivery.zoneId))
            .sort((left, right) => (load.get(left.id) ?? 0) - (load.get(right.id) ?? 0) || left.id.localeCompare(right.id));
        const chosen = candidates[0];
        if (!chosen) {
            continue;
        }
        updates.push({ id: delivery.id, riderId: chosen.id });
        load.set(chosen.id, (load.get(chosen.id) ?? 0) + delivery.qty);
    }
    return updates;
}
const ON_RUN = new Set(['SCHEDULED', 'OUT', 'DELIVERED', 'FAILED', 'MISSED']);
export function pouchTotals(rows) {
    const totals = new Map();
    for (const row of rows) {
        if (!ON_RUN.has(row.status)) {
            continue;
        }
        const current = totals.get(row.productId) ?? { productId: row.productId, name: row.name, unit: row.unit, qty: 0 };
        current.qty += row.qty;
        totals.set(row.productId, current);
    }
    return [...totals.values()].sort((left, right) => left.name.localeCompare(right.name) || left.unit.localeCompare(right.unit));
}
//# sourceMappingURL=route-order.js.map