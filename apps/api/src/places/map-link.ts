/** Reads a point out of pasted text: "31.5061, 74.3371", or a Google / Apple Maps link. */
export function pointInText(text: string): { lat: number; lng: number } | null {
  const value = decodeURIComponent(text.trim().replace(/\+/g, ' '));
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, // the exact place in a Google Maps link
    /[?&](?:q|query|ll|sll|daddr|destination|center)=(?:loc:)?\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, // where the map was centred
    /\/maps\/(?:place|search|dir)\/(?:[^/]*\/)?(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(value);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

/** Short map links that only say where they lead after a redirect. */
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl', 'g.co']);
/** Where those redirects may go: Google Maps itself, nowhere else. */
const MAP_HOSTS = /^(?:www\.|maps\.)?google\.(?:com|com\.pk)$|^maps\.app\.goo\.gl$|^goo\.gl$|^g\.co$|^consent\.google\.com$/;

export function isShortMapLink(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' && SHORT_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Follows a short Google Maps link, only through Google hosts and at most five hops, and reads the point from where it lands. */
export async function pointFromShortLink(text: string, fetchImpl: typeof fetch = fetch): Promise<{ lat: number; lng: number } | null> {
  let href = text.trim();
  for (let hop = 0; hop < 5; hop += 1) {
    const url = new URL(href);
    if (url.protocol !== 'https:' || !MAP_HOSTS.test(url.hostname)) {
      return null;
    }
    const found = pointInText(href);
    if (found) {
      return found;
    }
    const response = await fetchImpl(href, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (map link reader)' } });
    const next = response.headers.get('location');
    if (!next) {
      // Some links land on a page whose address is only inside it.
      const body = response.ok ? (await response.text()).slice(0, 200_000) : '';
      return pointInText(body.match(/https:\/\/www\.google\.com\/maps\/[^"'\s<>]+/)?.[0] ?? '');
    }
    // A consent page carries the real link in `continue`.
    const target = new URL(next, href);
    href = target.hostname === 'consent.google.com' ? (target.searchParams.get('continue') ?? '') : target.toString();
    if (!href) {
      return null;
    }
  }
  return null;
}
