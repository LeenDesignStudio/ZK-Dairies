import type { MapPoint } from '@/components/street-map';

export type SlotName = 'MORNING' | 'EVENING';
export type Zone = {
  id: string;
  name: string;
  active: boolean;
  slots: SlotName[];
  minBalance: number;
  polygon: unknown;
  riders: number;
  riderIds: string[];
  customers: number;
  leads: number;
};
export type Span = { from: string; to: string };
export type SlotSettings = { morning: Span; evening: Span; sundays: boolean; holidays: boolean };

export const LAHORE: MapPoint = { lat: 31.5204, lng: 74.3587 };

function ringPoints(ring: unknown): MapPoint[] {
  if (!Array.isArray(ring)) {
    return [];
  }
  const points = ring.flatMap((pair: unknown) => (Array.isArray(pair) && typeof pair[0] === 'number' && typeof pair[1] === 'number' ? [{ lng: pair[0], lat: pair[1] }] : []));
  const first = points[0];
  const last = points.at(-1);
  return first && last && points.length > 1 && first.lat === last.lat && first.lng === last.lng ? points.slice(0, -1) : points;
}

function ringsOf(polygon: unknown): unknown[] {
  return typeof polygon === 'object' && polygon !== null && 'coordinates' in polygon && Array.isArray(polygon.coordinates) ? polygon.coordinates : [];
}

/** The corners of a saved shape, without the last one that only closes it. */
export function cornersOf(polygon: unknown): MapPoint[] {
  return ringPoints(ringsOf(polygon)[0]);
}

/** Areas cut out of a shape, such as a neighbourhood inside a wider area. */
export function holesOf(polygon: unknown): MapPoint[][] {
  return ringsOf(polygon)
    .slice(1)
    .map(ringPoints)
    .filter((ring) => ring.length >= 3);
}

function ringContains(ring: MapPoint[], point: MapPoint): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a && b && a.lng > point.lng !== b.lng > point.lng && point.lat < ((b.lat - a.lat) * (point.lng - a.lng)) / (b.lng - a.lng) + a.lat) {
      inside = !inside;
    }
  }
  return inside;
}

function ringArea(ring: MapPoint[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a && b) {
      sum += b.lng * a.lat - a.lng * b.lat;
    }
  }
  return Math.abs(sum) / 2;
}

/** Plane area of a shape with its holes removed, only to rank zones against each other. */
export function areaOf(polygon: unknown): number {
  return holesOf(polygon).reduce((area, hole) => area - ringArea(hole), ringArea(cornersOf(polygon)));
}

/** "6–9 am" */
export function spanText({ from, to }: Span): string {
  const part = (time: string) => ({ text: `${Number(time.slice(0, 2)) % 12 || 12}${time.endsWith(':00') ? '' : time.slice(2)}`, half: Number(time.slice(0, 2)) < 12 ? 'am' : 'pm' });
  const start = part(from);
  const end = part(to);
  return start.half === end.half ? `${start.text}–${end.text} ${end.half}` : `${start.text} ${start.half}–${end.text} ${end.half}`;
}

/** The zone a pin falls in, if any: the smallest active zone containing it, as the API decides. The API checks again when the account is saved. */
export function zoneAt(zones: readonly Zone[], point: MapPoint): Zone | null {
  const matches = zones.filter(
    (zone) => zone.active && ringContains(cornersOf(zone.polygon), point) && !holesOf(zone.polygon).some((hole) => ringContains(hole, point)),
  );
  matches.sort((left, right) => areaOf(left.polygon) - areaOf(right.polygon) || left.name.localeCompare(right.name));
  return matches[0] ?? null;
}
