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

function textOf(value: unknown): string {
  return typeof value === 'object' && value !== null && 'text' in value && typeof value.text === 'string' ? value.text : '';
}

/** Suggestions from the Places API (New) autocomplete answer. */
export function hitsFromAutocomplete(body: unknown): { id: string; title: string; detail: string }[] {
  if (typeof body !== 'object' || body === null || !('suggestions' in body) || !Array.isArray(body.suggestions)) {
    return [];
  }
  const hits: { id: string; title: string; detail: string }[] = [];
  for (const row of body.suggestions as unknown[]) {
    const place = typeof row === 'object' && row !== null && 'placePrediction' in row ? row.placePrediction : null;
    if (typeof place !== 'object' || place === null || !('placeId' in place) || typeof place.placeId !== 'string') {
      continue;
    }
    const format = 'structuredFormat' in place && typeof place.structuredFormat === 'object' && place.structuredFormat !== null ? place.structuredFormat : null;
    const title = format && 'mainText' in format ? textOf(format.mainText) : '';
    const detail = format && 'secondaryText' in format ? textOf(format.secondaryText) : '';
    const whole = 'text' in place ? textOf(place.text) : '';
    if (title || whole) {
      hits.push({ id: place.placeId, title: title || whole, detail });
    }
  }
  return hits;
}

/** Point and address from a Places API (New) place answer. */
export function spotFromPlace(body: unknown): { lat: number; lng: number; address: string } | null {
  if (typeof body !== 'object' || body === null || !('location' in body) || typeof body.location !== 'object' || body.location === null) {
    return null;
  }
  const location = body.location;
  const lat = 'latitude' in location && typeof location.latitude === 'number' ? location.latitude : null;
  const lng = 'longitude' in location && typeof location.longitude === 'number' ? location.longitude : null;
  if (lat === null || lng === null) {
    return null;
  }
  const address = 'formattedAddress' in body && typeof body.formattedAddress === 'string' ? body.formattedAddress : '';
  return { lat, lng, address };
}

/** Suggestions from the older Places autocomplete answer. ZERO_RESULTS is an empty list; any other failure is null. */
export function hitsFromLegacyAutocomplete(body: unknown): { id: string; title: string; detail: string }[] | null {
  if (typeof body !== 'object' || body === null || !('status' in body)) {
    return null;
  }
  if (body.status === 'ZERO_RESULTS') {
    return [];
  }
  if (body.status !== 'OK' || !('predictions' in body) || !Array.isArray(body.predictions)) {
    return null;
  }
  const hits: { id: string; title: string; detail: string }[] = [];
  for (const row of body.predictions as unknown[]) {
    if (typeof row !== 'object' || row === null || !('place_id' in row) || typeof row.place_id !== 'string') {
      continue;
    }
    const format = 'structured_formatting' in row && typeof row.structured_formatting === 'object' && row.structured_formatting !== null ? row.structured_formatting : null;
    const title = format && 'main_text' in format && typeof format.main_text === 'string' ? format.main_text : '';
    const detail = format && 'secondary_text' in format && typeof format.secondary_text === 'string' ? format.secondary_text : '';
    const whole = 'description' in row && typeof row.description === 'string' ? row.description : '';
    if (title || whole) {
      hits.push({ id: row.place_id, title: title || whole, detail });
    }
  }
  return hits;
}

/** Point and address from the older Place Details answer. NOT_FOUND is null. */
export function spotFromLegacyDetails(body: unknown): { lat: number; lng: number; address: string } | null | 'failed' {
  if (typeof body !== 'object' || body === null || !('status' in body)) {
    return 'failed';
  }
  if (body.status === 'NOT_FOUND' || body.status === 'INVALID_REQUEST') {
    return null;
  }
  if (body.status !== 'OK' || !('result' in body) || typeof body.result !== 'object' || body.result === null) {
    return 'failed';
  }
  const result = body.result;
  const geometry = 'geometry' in result && typeof result.geometry === 'object' && result.geometry !== null ? result.geometry : null;
  const location = geometry && 'location' in geometry && typeof geometry.location === 'object' && geometry.location !== null ? geometry.location : null;
  if (!location || !('lat' in location) || !('lng' in location) || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
    return 'failed';
  }
  const address = 'formatted_address' in result && typeof result.formatted_address === 'string' ? result.formatted_address : '';
  return { lat: location.lat, lng: location.lng, address };
}

/** The first written address of a reverse geocode answer. */
export function addressFromGeocode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('results' in body) || !Array.isArray(body.results)) {
    return null;
  }
  const first: unknown = body.results[0];
  return typeof first === 'object' && first !== null && 'formatted_address' in first && typeof first.formatted_address === 'string' && first.formatted_address ? first.formatted_address : null;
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
