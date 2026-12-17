function ring(value) {
    if (!Array.isArray(value) || value.length < 4) {
        return null;
    }
    const points = [];
    for (const point of value) {
        if (!Array.isArray(point) || point.length < 2) {
            return null;
        }
        const lng = point[0];
        const lat = point[1];
        if (typeof lng !== 'number' || typeof lat !== 'number') {
            return null;
        }
        points.push([lng, lat]);
    }
    return points;
}
function ringsOf(polygon) {
    if (typeof polygon !== 'object' || polygon === null) {
        return null;
    }
    const record = polygon;
    if (record.type !== 'Polygon' || !Array.isArray(record.coordinates)) {
        return null;
    }
    const rings = [];
    for (const item of record.coordinates) {
        const parsed = ring(item);
        if (!parsed) {
            return null;
        }
        rings.push(parsed);
    }
    return rings.length > 0 ? rings : null;
}
function ringContains(points, lng, lat) {
    let inside = false;
    for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
        const current = points[index];
        const prior = points[previous];
        const currentLng = current?.[0];
        const currentLat = current?.[1];
        const priorLng = prior?.[0];
        const priorLat = prior?.[1];
        if (currentLng === undefined || currentLat === undefined || priorLng === undefined || priorLat === undefined) {
            continue;
        }
        const crosses = currentLat > lat !== priorLat > lat;
        const edge = ((priorLng - currentLng) * (lat - currentLat)) / (priorLat - currentLat) + currentLng;
        if (crosses && lng < edge) {
            inside = !inside;
        }
    }
    return inside;
}
export function polygonContains(polygon, lat, lng) {
    const rings = ringsOf(polygon);
    const outer = rings?.[0];
    if (!outer || !ringContains(outer, lng, lat)) {
        return false;
    }
    for (const hole of rings.slice(1)) {
        if (ringContains(hole, lng, lat)) {
            return false;
        }
    }
    return true;
}
/** First active zone whose polygon contains the point, ordered by name. */
export function zoneForPoint(zones, lat, lng) {
    const matches = zones.filter((zone) => zone.active && polygonContains(zone.polygon, lat, lng));
    matches.sort((left, right) => left.name.localeCompare(right.name));
    return matches[0] ?? null;
}
//# sourceMappingURL=zone.js.map