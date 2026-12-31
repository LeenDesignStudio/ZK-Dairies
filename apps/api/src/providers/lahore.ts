/** The box around Lahore district that address search keeps to. Deliveries are only in Lahore. */
export const LAHORE_BOUNDS = { south: 31.2, west: 74.0, north: 31.75, east: 74.6 } as const;

export function inLahore(point: { lat: number; lng: number }): boolean {
  return point.lat >= LAHORE_BOUNDS.south && point.lat <= LAHORE_BOUNDS.north && point.lng >= LAHORE_BOUNDS.west && point.lng <= LAHORE_BOUNDS.east;
}

/** With a 30 km radius this circle covers the same city, for Google APIs that take a circle instead of a box. */
export const LAHORE_MIDDLE = { lat: 31.475, lng: 74.3 } as const;
