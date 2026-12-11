import type { TravelEstimate } from './types.js';

type FetchLike = typeof fetch;

export function orderFromDirections(body: unknown, stopIds: readonly string[]): string[] | null {
  if (typeof body !== 'object' || body === null || !('routes' in body)) {
    return null;
  }
  const routes = body.routes;
  if (!Array.isArray(routes) || routes.length === 0 || typeof routes[0] !== 'object' || routes[0] === null) {
    return null;
  }
  const order = 'waypoint_order' in routes[0] ? routes[0].waypoint_order : null;
  if (!Array.isArray(order) || order.length !== stopIds.length) {
    return null;
  }
  const ids = order.map((index) => (typeof index === 'number' ? stopIds[index] : undefined));
  if (ids.some((id) => id === undefined)) {
    return null;
  }
  const unique = new Set(ids);
  if (unique.size !== stopIds.length) {
    return null;
  }
  return ids.filter((id): id is string => id !== undefined);
}

export function etaFromMatrix(body: unknown): TravelEstimate | null {
  if (typeof body !== 'object' || body === null || !('rows' in body) || !Array.isArray(body.rows)) {
    return null;
  }
  const row = body.rows[0];
  if (typeof row !== 'object' || row === null || !('elements' in row) || !Array.isArray(row.elements)) {
    return null;
  }
  const element = row.elements[0];
  if (typeof element !== 'object' || element === null || !('status' in element) || element.status !== 'OK') {
    return null;
  }
  const duration = 'duration' in element && typeof element.duration === 'object' && element.duration !== null ? element.duration : null;
  const distance = 'distance' in element && typeof element.distance === 'object' && element.distance !== null ? element.distance : null;
  const seconds = duration && 'value' in duration && typeof duration.value === 'number' ? duration.value : null;
  const meters = distance && 'value' in distance && typeof distance.value === 'number' ? distance.value : null;
  if (seconds === null || meters === null || seconds < 0 || meters < 0) {
    return null;
  }
  return { seconds, meters };
}

export function pointFromGeocode(body: unknown): { lat: string; lng: string; formatted: string } | null {
  if (typeof body !== 'object' || body === null || !('results' in body) || !Array.isArray(body.results)) {
    return null;
  }
  const first = body.results[0];
  if (typeof first !== 'object' || first === null || !('geometry' in first) || typeof first.geometry !== 'object' || first.geometry === null) {
    return null;
  }
  const location = 'location' in first.geometry && typeof first.geometry.location === 'object' ? first.geometry.location : null;
  if (!location || !('lat' in location) || !('lng' in location) || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    return null;
  }
  const formatted = 'formatted_address' in first && typeof first.formatted_address === 'string' ? first.formatted_address : '';
  return { lat: String(location.lat), lng: String(location.lng), formatted };
}

export function sessionFromBody(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('session' in body) || typeof body.session !== 'string' || body.session.length === 0) {
    return null;
  }
  return body.session;
}

export async function readJson(response: Response): Promise<unknown> {
  return response.json() as Promise<unknown>;
}

export type GoogleFetch = FetchLike;
