import { BadRequestException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { inLahore } from '../providers/lahore.js';
import { isShortMapLink, pointFromShortLink, pointInText } from './map-link.js';
import { MAPS } from '../providers/tokens.js';
import type { MapsProvider, PlaceHit, PlaceSpot } from '../providers/types.js';

const session = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
const coordinate = (min: number, max: number) => z.coerce.number().finite().min(min).max(max);

const searchSchema = z.object({
  q: z.string().trim().min(2).max(120),
  session,
  lat: coordinate(-90, 90).optional(),
  lng: coordinate(-180, 180).optional(),
});
const spotSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_:-]{1,300}$/), session });
const linkSchema = z.object({ text: z.string().trim().min(3).max(2000) });
const pointSchema = z.object({ lat: coordinate(-90, 90), lng: coordinate(-180, 180) });

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException('Check the address search and try again.');
  }
  return result.data;
}

/** Address search for every screen that asks where something is: suggestions, the picked place, and the address at a map point. */
@Injectable()
export class PlacesService {
  private readonly log = new Logger(PlacesService.name);

  /** Swappable in tests; short map links are followed with it. */
  fetchImpl: typeof fetch = fetch;

  constructor(@Inject(MAPS) private readonly maps: MapsProvider) {}

  async search(query: unknown): Promise<PlaceHit[]> {
    const input = parse(searchSchema, query);
    const near = input.lat !== undefined && input.lng !== undefined ? { lat: input.lat, lng: input.lng } : undefined;
    try {
      return (await this.maps.searchPlaces({ text: input.q, session: input.session, near })) ?? [];
    } catch (error) {
      // Typing can go on without suggestions; the pin can still be dropped by hand.
      this.log.warn(`Address search failed: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }

  async spot(query: unknown): Promise<PlaceSpot> {
    const input = parse(spotSchema, query);
    let found: PlaceSpot | null;
    try {
      found = (await this.maps.placeSpot(input)) ?? null;
    } catch (error) {
      this.log.warn(`Place lookup failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException('The map could not find that place. Drop the pin on the map instead.');
    }
    if (!found) {
      throw new NotFoundException('That place was not found. Drop the pin on the map instead.');
    }
    if (!inLahore(found)) {
      throw new BadRequestException('That address is outside Lahore. We deliver only in Lahore.');
    }
    return found;
  }

  /** A pasted map link or "lat, lng": the point and its street address, for a pin shared on WhatsApp or anywhere else. */
  async fromLink(query: unknown): Promise<PlaceSpot> {
    const { text } = parse(linkSchema, query);
    let point = pointInText(text);
    if (!point && isShortMapLink(text)) {
      try {
        point = await pointFromShortLink(text, this.fetchImpl);
      } catch (error) {
        this.log.warn(`Map link could not be opened: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (!point) {
      throw new BadRequestException('That link has no map point. Open the pin in Google Maps, copy its link, and paste it here.');
    }
    if (!inLahore(point)) {
      throw new BadRequestException('That address is outside Lahore. We deliver only in Lahore.');
    }
    const { address } = await this.addressAt(point);
    return { ...point, address: address ?? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` };
  }

  async addressAt(query: unknown): Promise<{ address: string | null }> {
    const input = parse(pointSchema, query);
    try {
      return { address: (await this.maps.addressAt(input)) ?? null };
    } catch (error) {
      this.log.warn(`Reverse geocode failed: ${error instanceof Error ? error.message : String(error)}`);
      return { address: null };
    }
  }
}
