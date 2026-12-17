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

/** The corners of a saved shape, without the last one that only closes it. */
export function cornersOf(polygon: unknown): MapPoint[] {
  if (typeof polygon !== 'object' || polygon === null || !('coordinates' in polygon) || !Array.isArray(polygon.coordinates)) {
    return [];
  }
  const ring: unknown = polygon.coordinates[0];
  if (!Array.isArray(ring)) {
    return [];
  }
  const points = ring.flatMap((pair: unknown) => (Array.isArray(pair) && typeof pair[0] === 'number' && typeof pair[1] === 'number' ? [{ lng: pair[0], lat: pair[1] }] : []));
  const first = points[0];
  const last = points.at(-1);
  return first && last && points.length > 1 && first.lat === last.lat && first.lng === last.lng ? points.slice(0, -1) : points;
}

/** "6–9 am" */
export function spanText({ from, to }: Span): string {
  const part = (time: string) => ({ text: `${Number(time.slice(0, 2)) % 12 || 12}${time.endsWith(':00') ? '' : time.slice(2)}`, half: Number(time.slice(0, 2)) < 12 ? 'am' : 'pm' });
  const start = part(from);
  const end = part(to);
  return start.half === end.half ? `${start.text}–${end.text} ${end.half}` : `${start.text} ${start.half}–${end.text} ${end.half}`;
}

/** The zone a pin falls in, if any. The API checks again when the account is saved. */
export function zoneAt(zones: readonly Zone[], point: MapPoint): Zone | null {
  return (
    zones.find((zone) => {
      const ring = cornersOf(zone.polygon);
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i];
        const b = ring[j];
        if (a && b && a.lng > point.lng !== b.lng > point.lng && point.lat < ((b.lat - a.lat) * (point.lng - a.lng)) / (b.lng - a.lng) + a.lat) {
          inside = !inside;
        }
      }
      return zone.active && inside;
    }) ?? null
  );
}
