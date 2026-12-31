import { describe, expect, it } from 'vitest';
import { FakeMapsProvider } from '../providers/fake.js';
import { isShortMapLink, pointFromShortLink, pointInText } from './map-link.js';
import { PlacesService } from './places.service.js';

describe('pasted map links', () => {
  it('reads coordinates and the common Google and Apple Maps link shapes', () => {
    expect(pointInText('31.5061, 74.3371')).toEqual({ lat: 31.5061, lng: 74.3371 });
    expect(pointInText('https://maps.google.com/?q=31.506123,74.337123')).toEqual({ lat: 31.506123, lng: 74.337123 });
    expect(pointInText('https://www.google.com/maps/search/?api=1&query=31.463537,74.417561')).toEqual({ lat: 31.463537, lng: 74.417561 });
    expect(pointInText('https://www.google.com/maps/place/Grand+Square+Mall/@31.5059,74.3369,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d31.5061!4d74.3371')).toEqual({ lat: 31.5061, lng: 74.3371 });
    expect(pointInText('https://www.google.com/maps/@31.47,74.41,15z')).toEqual({ lat: 31.47, lng: 74.41 });
    expect(pointInText('https://maps.apple.com/?ll=31.5061,74.3371&q=Dropped%20Pin')).toEqual({ lat: 31.5061, lng: 74.3371 });
    expect(pointInText('https://www.google.com/maps/place/31.5061,74.3371')).toEqual({ lat: 31.5061, lng: 74.3371 });
    expect(pointInText('House 10, Street 7, DHA')).toBeNull();
    expect(isShortMapLink('https://maps.app.goo.gl/AbC123')).toBe(true);
    expect(isShortMapLink('https://example.com/AbC123')).toBe(false);
  });

  it('follows a short link through Google only', async () => {
    const hops: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      hops.push(String(url));
      return new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/Mall/@31.50,74.33,17z/data=!3d31.5061!4d74.3371' } });
    }) as typeof fetch;
    expect(await pointFromShortLink('https://maps.app.goo.gl/AbC123', fetchImpl)).toEqual({ lat: 31.5061, lng: 74.3371 });
    expect(hops).toEqual(['https://maps.app.goo.gl/AbC123']);

    const elsewhere = (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/?q=31.5,74.3' } })) as unknown as typeof fetch;
    expect(await pointFromShortLink('https://maps.app.goo.gl/AbC123', elsewhere)).toBeNull();
  });

  it('turns a pasted link into a pin with its address, and refuses points outside Lahore', async () => {
    const service = new PlacesService(new FakeMapsProvider());
    expect(await service.fromLink({ text: 'https://maps.google.com/?q=31.4625,74.4085' })).toEqual({ lat: 31.4625, lng: 74.4085, address: 'Near DHA Phase 5, Lahore, Pakistan' });
    await expect(service.fromLink({ text: 'https://maps.google.com/?q=24.86,67.01' })).rejects.toThrow('outside Lahore');
    await expect(service.fromLink({ text: 'just some words' })).rejects.toThrow('no map point');
  });
});
