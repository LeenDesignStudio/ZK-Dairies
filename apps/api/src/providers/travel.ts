const CITY_SPEED_KMH = 25;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function distanceMeters(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const lat = toRadians(to.lat - from.lat);
  const lng = toRadians(to.lng - from.lng);
  const fromLat = toRadians(from.lat);
  const toLat = toRadians(to.lat);
  const h = Math.sin(lat / 2) ** 2 + Math.cos(fromLat) * Math.cos(toLat) * Math.sin(lng / 2) ** 2;
  return Math.round(2 * Math.asin(Math.min(1, Math.sqrt(h))) * 6371 * 1000);
}

/** Straight-line time at city speed. Used when the maps provider has no road API. */
export function etaFromPoints(
  origin: { lat: string; lng: string },
  destination: { lat: string; lng: string },
): { seconds: number; meters: number } | null {
  const from = point(origin);
  const to = point(destination);
  if (!from || !to) {
    return null;
  }
  const meters = distanceMeters(from, to);
  const seconds = Math.max(60, Math.round((meters / 1000 / CITY_SPEED_KMH) * 3600));
  return meters === 0 ? { seconds: 0, meters: 0 } : { seconds, meters };
}

function point(value: { lat: string; lng: string }): { lat: number; lng: number } | null {
  const lat = Number(value.lat);
  const lng = Number(value.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}
