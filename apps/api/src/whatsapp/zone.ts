export type ZoneShape = {
  id: string;
  name: string;
  active: boolean;
  slots: readonly ('MORNING' | 'EVENING')[];
  polygon: unknown;
};

function ring(value: unknown): number[][] | null {
  if (!Array.isArray(value) || value.length < 4) {
    return null;
  }
  const points: number[][] = [];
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

function ringsOf(polygon: unknown): number[][][] | null {
  if (typeof polygon !== 'object' || polygon === null) {
    return null;
  }
  const record = polygon as { type?: unknown; coordinates?: unknown };
  if (record.type !== 'Polygon' || !Array.isArray(record.coordinates)) {
    return null;
  }
  const rings: number[][][] = [];
  for (const item of record.coordinates) {
    const parsed = ring(item);
    if (!parsed) {
      return null;
    }
    rings.push(parsed);
  }
  return rings.length > 0 ? rings : null;
}

function ringContains(points: number[][], lng: number, lat: number): boolean {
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

export function polygonContains(polygon: unknown, lat: number, lng: number): boolean {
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

function ringArea(points: number[][]): number {
  let sum = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const current = points[index];
    const prior = points[previous];
    if (current && prior && current.length >= 2 && prior.length >= 2) {
      sum += (prior[0] ?? 0) * (current[1] ?? 0) - (current[0] ?? 0) * (prior[1] ?? 0);
    }
  }
  return Math.abs(sum) / 2;
}

/** Plane area in square degrees, holes removed. Only used to rank zones against each other. */
export function polygonArea(polygon: unknown): number {
  const rings = ringsOf(polygon);
  if (!rings?.[0]) {
    return Number.POSITIVE_INFINITY;
  }
  return rings.slice(1).reduce((area, hole) => area - ringArea(hole), ringArea(rings[0]));
}

/**
 * The most specific active zone containing the point: the smallest polygon wins, so an area
 * inside a wider one (or inside the city-wide fallback) takes the address. Ties go by name.
 */
export function zoneForPoint(zones: readonly ZoneShape[], lat: number, lng: number): ZoneShape | null {
  const matches = zones
    .filter((zone) => zone.active && polygonContains(zone.polygon, lat, lng))
    .map((zone) => ({ zone, area: polygonArea(zone.polygon) }));
  matches.sort((left, right) => left.area - right.area || left.zone.name.localeCompare(right.zone.name));
  return matches[0]?.zone ?? null;
}
