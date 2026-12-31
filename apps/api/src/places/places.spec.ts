import { describe, expect, it } from 'vitest';
import { limitGroup } from '../http/limit.js';
import { FakeMapsProvider } from '../providers/fake.js';
import { addressFromGeocode, hitsFromAutocomplete, spotFromPlace } from '../providers/google-maps.js';
import { GoogleMapsProvider } from '../providers/real.js';
import type { MapsProvider } from '../providers/types.js';
import { PlacesService } from './places.service.js';

const SESSION = '3f2a9c1e-7b4d-4e8a-9c0f-1a2b3c4d5e6f';

describe('address search', () => {
  it('reads Google autocomplete, place and reverse-geocode answers', () => {
    expect(
      hitsFromAutocomplete({
        suggestions: [
          { placePrediction: { placeId: 'abc', text: { text: 'Y Block, DHA Phase 3, Lahore' }, structuredFormat: { mainText: { text: 'Y Block' }, secondaryText: { text: 'DHA Phase 3, Lahore' } } } },
          { queryPrediction: { text: { text: 'milk shops' } } },
          { placePrediction: { placeId: 'def', text: { text: 'Gulberg, Lahore' } } },
        ],
      }),
    ).toEqual([
      { id: 'abc', title: 'Y Block', detail: 'DHA Phase 3, Lahore' },
      { id: 'def', title: 'Gulberg, Lahore', detail: '' },
    ]);
    expect(hitsFromAutocomplete({})).toEqual([]);
    expect(spotFromPlace({ location: { latitude: 31.47, longitude: 74.38 }, formattedAddress: 'Y Block, Lahore' })).toEqual({ lat: 31.47, lng: 74.38, address: 'Y Block, Lahore' });
    expect(spotFromPlace({ formattedAddress: 'no point' })).toBeNull();
    expect(addressFromGeocode({ results: [{ formatted_address: '12 Main Blvd, Lahore' }] })).toBe('12 Main Blvd, Lahore');
    expect(addressFromGeocode({ results: [] })).toBeNull();
  });

  it('sends the key in a header, the session token and a Pakistan filter to Google', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(url), init });
      if (String(url).includes('autocomplete')) {
        return Response.json({ suggestions: [{ placePrediction: { placeId: 'p1', structuredFormat: { mainText: { text: 'DHA Phase 5' }, secondaryText: { text: 'Lahore' } } } }] });
      }
      if (String(url).includes('/places/p1')) {
        return Response.json({ location: { latitude: 31.46, longitude: 74.41 }, formattedAddress: 'DHA Phase 5, Lahore, Pakistan' });
      }
      if (String(url).includes('/places/gone')) {
        return new Response('', { status: 404 });
      }
      return Response.json({ results: [{ formatted_address: 'Street 7, DHA Phase 5, Lahore' }] });
    }) as typeof fetch;
    const google = new GoogleMapsProvider('test-key', fetchImpl);
    expect(await google.searchPlaces({ text: 'dha 5', session: SESSION })).toEqual([{ id: 'p1', title: 'DHA Phase 5', detail: 'Lahore' }]);
    const body = JSON.parse(String(seen[0]?.init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ input: 'dha 5', sessionToken: SESSION, includedRegionCodes: ['pk'], locationRestriction: { rectangle: { low: { latitude: 31.2, longitude: 74 }, high: { latitude: 31.75, longitude: 74.6 } } } });
    expect((seen[0]?.init?.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('test-key');
    expect(await google.placeSpot({ id: 'p1', session: SESSION })).toEqual({ lat: 31.46, lng: 74.41, address: 'DHA Phase 5, Lahore, Pakistan' });
    expect(seen[1]?.url).toContain(`sessionToken=${SESSION}`);
    expect((seen[1]?.init?.headers as Record<string, string>)['X-Goog-FieldMask']).toBe('location,formattedAddress');
    expect(await google.placeSpot({ id: 'gone', session: SESSION })).toBeNull();
    expect(await google.addressAt({ lat: 31.46, lng: 74.41 })).toBe('Street 7, DHA Phase 5, Lahore');
    expect(seen[3]?.url).toContain('latlng=31.46%2C74.41');
    await expect(new GoogleMapsProvider().searchPlaces({ text: 'dha', session: SESSION })).rejects.toThrow('not configured');
  });

  it('falls back to the older Places API when Google refuses Places API (New)', async () => {
    const seen: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      const href = String(url);
      seen.push(href);
      if (href.startsWith('https://places.googleapis.com')) {
        return Response.json({ error: { status: 'PERMISSION_DENIED' } }, { status: 403 });
      }
      if (href.includes('place/autocomplete')) {
        return Response.json({ status: 'OK', predictions: [{ place_id: 'g1', description: 'Grand Square Mall, Gulberg III, Lahore', structured_formatting: { main_text: 'Grand Square Mall', secondary_text: 'Gulberg III, Lahore' } }] });
      }
      if (href.includes('place/details')) {
        return Response.json({ status: 'OK', result: { geometry: { location: { lat: 31.506, lng: 74.337 } }, formatted_address: '8-E/3 Main Boulevard Gulberg, Lahore' } });
      }
      return Response.json({ status: 'REQUEST_DENIED' });
    }) as typeof fetch;
    const google = new GoogleMapsProvider('test-key', fetchImpl);
    expect(await google.searchPlaces({ text: 'grand square', session: SESSION })).toEqual([{ id: 'g1', title: 'Grand Square Mall', detail: 'Gulberg III, Lahore' }]);
    expect(seen[1]).toContain('strictbounds=true');
    expect(seen[1]).toContain(`sessiontoken=${SESSION}`);
    expect(await google.placeSpot({ id: 'g1', session: SESSION })).toEqual({ lat: 31.506, lng: 74.337, address: '8-E/3 Main Boulevard Gulberg, Lahore' });
    // Once refused, the new API is not asked again.
    expect(seen.filter((href) => href.startsWith('https://places.googleapis.com'))).toHaveLength(1);
  });

  it('finds Lahore places offline with the fake maps', async () => {
    const fake = new FakeMapsProvider();
    const hits = await fake.searchPlaces({ text: 'dha 5' });
    expect(hits.map((hit) => hit.title)).toEqual(['DHA Phase 5']);
    expect(await fake.placeSpot({ id: hits[0]?.id ?? '' })).toMatchObject({ address: 'DHA Phase 5, Lahore, Pakistan' });
    expect(await fake.addressAt({ lat: 31.51, lng: 74.344 })).toMatch(/Gulberg III|Liberty/);
  });

  it('checks input, hides provider failures from typing, and reports a missing place', async () => {
    const service = new PlacesService(new FakeMapsProvider());
    expect(await service.search({ q: 'gulberg', session: SESSION })).toHaveLength(2);
    await expect(service.search({ q: 'g', session: SESSION })).rejects.toThrow('Check the address search');
    await expect(service.search({ q: 'gulberg', session: 'bad token!' })).rejects.toThrow('Check the address search');
    await expect(service.spot({ id: 'nowhere', session: SESSION })).rejects.toThrow('not found');
    expect(await service.addressAt({ lat: '31.46', lng: '74.41' })).toEqual({ address: 'Near DHA Phase 5, Lahore, Pakistan' });
    await expect(service.addressAt({ lat: '91', lng: '74' })).rejects.toThrow('Check the address search');

    const broken = { searchPlaces: () => Promise.reject(new Error('quota')), placeSpot: () => Promise.reject(new Error('quota')), addressAt: () => Promise.reject(new Error('quota')) } as unknown as MapsProvider;
    const karachi = { placeSpot: () => Promise.resolve({ lat: 24.86, lng: 67.0, address: 'Clifton, Karachi' }) } as unknown as MapsProvider;
    await expect(new PlacesService(karachi).spot({ id: 'k1', session: SESSION })).rejects.toThrow('outside Lahore');
    const failing = new PlacesService(broken);
    expect(await failing.search({ q: 'gulberg', session: SESSION })).toEqual([]);
    expect(await failing.addressAt({ lat: 31.4, lng: 74.3 })).toEqual({ address: null });
    await expect(failing.spot({ id: 'p1', session: SESSION })).rejects.toThrow('could not find');
  });

  it('rate-limits only the public search', () => {
    expect(limitGroup('GET', '/places/search')).toBe('places');
    expect(limitGroup('GET', '/ops/places/search')).toBeNull();
  });
});
