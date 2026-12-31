import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createTransport } from 'nodemailer';
import { addressFromGeocode, etaFromMatrix, hitsFromAutocomplete, hitsFromLegacyAutocomplete, spotFromLegacyDetails, orderFromDirections, pointFromGeocode, readJson, sessionFromBody, spotFromPlace } from './google-maps.js';
import type { EmailProvider, MapsProvider, PlaceHit, PlaceSpot, PushProvider, SmsProvider, StorageProvider } from './types.js';

import { LAHORE_BOUNDS, LAHORE_MIDDLE } from './lahore.js';
export { MetaWhatsAppProvider } from './meta-whatsapp.js';

const SIGNED_URL_SECONDS = 900;

type StoredObject = { key: string; body: Uint8Array; contentType: string };

export type S3Io = {
  put(input: StoredObject): Promise<void>;
  signedUrl(key: string): Promise<string>;
};

function clientFromEnv(): { client: S3Client; bucket: string } {
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY;
  const secretAccessKey = process.env.S3_SECRET_KEY;
  const bucket = process.env.S3_BUCKET;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error('not configured');
  }
  return {
    bucket,
    client: new S3Client({
      region: process.env.S3_REGION ?? 'us-east-1',
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

function notConfigured(): never {
  throw new Error('not configured');
}

export type SmsGatewayConfig = {
  /** Address of the SMS company's send API. {to}, {to_plus} and {message} are filled in. */
  url?: string;
  method?: 'GET' | 'POST';
  /** POST body template with the same placeholders, sent as-is (JSON or form text). */
  body?: string;
  contentType?: string;
  /** Text the company puts in a successful reply; without it any 2xx reply counts. */
  success?: string;
};

/** Fill {to}, {to_plus} and {message}; in a URL or form body the values are percent-encoded. */
export function fillSmsTemplate(template: string, input: { to: string; body: string }, mode: 'url' | 'json' | 'raw'): string {
  const digits = input.to.replace(/\D/g, '');
  const values: Record<string, string> = { to: digits, to_plus: `+${digits}`, message: input.body };
  return template.replace(/\{(to_plus|to|message)\}/g, (_match, key: string) => {
    const value = values[key] ?? '';
    if (mode === 'url') {
      return encodeURIComponent(value);
    }
    return mode === 'json' ? JSON.stringify(value).slice(1, -1) : value;
  });
}

/** Any SMS company with an HTTP send API (most Pakistani gateways), set up through env templates. */
export class GatewaySmsProvider implements SmsProvider {
  readonly name = 'gateway';

  constructor(
    private readonly config: SmsGatewayConfig = {},
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(input: { to: string; body: string }): Promise<{ id: string }> {
    const { url, method = 'GET', body, contentType = 'application/json', success } = this.config;
    if (!url) {
      notConfigured();
    }
    const json = contentType.includes('json');
    const response = await this.fetchImpl(fillSmsTemplate(url, input, 'url'), {
      method,
      ...(method === 'POST' && body
        ? { headers: { 'Content-Type': contentType }, body: fillSmsTemplate(body, input, json ? 'json' : contentType.includes('form') ? 'url' : 'raw') }
        : {}),
    });
    const text = await response.text();
    if (!response.ok || (success && !text.includes(success))) {
      throw new Error(`SMS gateway refused the message (${response.status})`);
    }
    return { id: text.trim().slice(0, 120) || `sms_${Date.now()}` };
  }
}

export type SmtpSender = { sendMail(message: { from: string; to: string; subject: string; text: string }): Promise<{ messageId?: string }> };

/** Email through any SMTP account: Gmail/Workspace, Zoho, Amazon SES, Brevo and so on. */
export class GatewayEmailProvider implements EmailProvider {
  readonly name = 'gateway';
  private transport: SmtpSender | undefined;

  constructor(
    private readonly config: { url?: string; from?: string } = {},
    transport?: SmtpSender,
  ) {
    this.transport = transport;
  }

  async send(input: { to: string; subject: string; body: string }): Promise<{ id: string }> {
    const { url, from } = this.config;
    if (!from || (!url && !this.transport)) {
      notConfigured();
    }
    this.transport ??= createTransport(url);
    const sent = await this.transport.sendMail({ from, to: input.to, subject: input.subject, text: input.body });
    return { id: sent.messageId ?? `email_${Date.now()}` };
  }
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

/** Push through Expo's push service, which forwards to Firebase (Android) and APNs (iOS). */
export class GatewayPushProvider implements PushProvider {
  readonly name = 'gateway';

  constructor(
    private readonly accessToken?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(input: { token: string; title: string; body: string }): Promise<{ id: string }> {
    if (!isExpoPushToken(input.token)) {
      throw new Error('not configured: not an Expo push token');
    }
    const response = await this.fetchImpl(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: JSON.stringify({ to: input.token, title: input.title, body: input.body, sound: 'default' }),
    });
    const reply = (await response.json().catch(() => null)) as { data?: { status?: string; id?: string; message?: string } } | null;
    const ticket = reply?.data;
    if (!response.ok || ticket?.status !== 'ok') {
      throw new Error(`Push refused: ${ticket?.message ?? response.status}`);
    }
    return { id: ticket.id ?? `push_${Date.now()}` };
  }
}

export class GoogleMapsProvider implements MapsProvider {
  readonly name = 'google';
  private mapSession: string | null = null;
  /** Set once Google refuses Places API (New) for this key; search then uses the older Places API, which most keys have. */
  private legacyPlaces = false;

  constructor(
    private readonly key?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async geocode(address: string): Promise<{ lat: string; lng: string; formatted: string }> {
    const body = await this.getJson('https://maps.googleapis.com/maps/api/geocode/json', { address });
    const point = pointFromGeocode(body);
    if (!point) {
      throw new Error('not configured');
    }
    return point;
  }

  async searchPlaces(input: { text: string; session: string; near?: { lat: number; lng: number } }): Promise<PlaceHit[]> {
    if (!this.legacyPlaces) {
      // Only places inside Lahore are suggested; nearer the map's centre come first.
      const near = input.near ? { origin: { latitude: input.near.lat, longitude: input.near.lng } } : {};
      const response = await this.fetchImpl('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.requireKey() },
        body: JSON.stringify({
          input: input.text,
          sessionToken: input.session,
          includedRegionCodes: ['pk'],
          languageCode: 'en',
          locationRestriction: {
            rectangle: {
              low: { latitude: LAHORE_BOUNDS.south, longitude: LAHORE_BOUNDS.west },
              high: { latitude: LAHORE_BOUNDS.north, longitude: LAHORE_BOUNDS.east },
            },
          },
          ...near,
        }),
      });
      if (response.ok) {
        return hitsFromAutocomplete(await readJson(response)).slice(0, 6);
      }
      if (response.status !== 403) {
        throw new Error('not configured');
      }
      this.legacyPlaces = true;
    }
    const body = await this.getJson('https://maps.googleapis.com/maps/api/place/autocomplete/json', {
      input: input.text,
      sessiontoken: input.session,
      components: 'country:pk',
      location: `${LAHORE_MIDDLE.lat},${LAHORE_MIDDLE.lng}`,
      radius: '30000',
      strictbounds: 'true',
      language: 'en',
    });
    const hits = hitsFromLegacyAutocomplete(body);
    if (!hits) {
      throw new Error('not configured');
    }
    return hits.slice(0, 6);
  }

  async placeSpot(input: { id: string; session: string }): Promise<PlaceSpot | null> {
    if (!this.legacyPlaces) {
      const response = await this.fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(input.id)}?sessionToken=${encodeURIComponent(input.session)}&languageCode=en`, {
        headers: { 'X-Goog-Api-Key': this.requireKey(), 'X-Goog-FieldMask': 'location,formattedAddress' },
      });
      if (response.status === 404) {
        return null;
      }
      if (response.ok) {
        return spotFromPlace(await readJson(response));
      }
      if (response.status !== 403) {
        throw new Error('not configured');
      }
      this.legacyPlaces = true;
    }
    const found = spotFromLegacyDetails(
      await this.getJson('https://maps.googleapis.com/maps/api/place/details/json', { place_id: input.id, sessiontoken: input.session, fields: 'geometry/location,formatted_address', language: 'en' }),
    );
    if (found === 'failed') {
      throw new Error('not configured');
    }
    return found;
  }

  async addressAt(input: { lat: number; lng: number }): Promise<string | null> {
    return addressFromGeocode(await this.getJson('https://maps.googleapis.com/maps/api/geocode/json', { latlng: `${input.lat},${input.lng}`, language: 'en' }));
  }

  async optimiseRoute(input: { origin: { lat: string; lng: string }; stops: { id: string; lat: string; lng: string }[] }): Promise<string[] | null> {
    if (input.stops.length === 0) {
      return [];
    }
    const origin = `${input.origin.lat},${input.origin.lng}`;
    const body = await this.getJson('https://maps.googleapis.com/maps/api/directions/json', {
      origin,
      destination: origin,
      waypoints: `optimize:true|${input.stops.map((stop) => `${stop.lat},${stop.lng}`).join('|')}`,
    });
    return orderFromDirections(body, input.stops.map((stop) => stop.id));
  }

  async eta(input: { origin: { lat: string; lng: string }; destination: { lat: string; lng: string } }) {
    const body = await this.getJson('https://maps.googleapis.com/maps/api/distancematrix/json', {
      origins: `${input.origin.lat},${input.origin.lng}`,
      destinations: `${input.destination.lat},${input.destination.lng}`,
    });
    return etaFromMatrix(body);
  }

  attribution(): string {
    return 'Google';
  }

  async tile(z: number, x: number, y: number): Promise<{ body: Uint8Array; contentType: string }> {
    const session = await this.session();
    const response = await this.fetchImpl(
      `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(this.requireKey())}`,
    );
    if (!response.ok) {
      throw new Error('not configured');
    }
    return { body: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'image/jpeg' };
  }

  private async session(): Promise<string> {
    if (this.mapSession) {
      return this.mapSession;
    }
    const response = await this.fetchImpl(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(this.requireKey())}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapType: 'roadmap', language: 'en', region: 'PK' }),
    });
    if (!response.ok) {
      throw new Error('not configured');
    }
    const session = sessionFromBody(await readJson(response));
    if (!session) {
      throw new Error('not configured');
    }
    this.mapSession = session;
    return session;
  }

  private requireKey(): string {
    if (!this.key) {
      throw new Error('not configured');
    }
    return this.key;
  }

  private async getJson(url: string, query: Record<string, string>): Promise<unknown> {
    const params = new URLSearchParams({ ...query, key: this.requireKey() });
    const response = await this.fetchImpl(`${url}?${params.toString()}`);
    if (!response.ok) {
      throw new Error('not configured');
    }
    return readJson(response);
  }
}

export class S3StorageProvider implements StorageProvider {
  readonly name = 's3';
  private cached: { client: S3Client; bucket: string } | undefined;

  constructor(private readonly io?: S3Io) {}

  async put(input: StoredObject): Promise<{ key: string }> {
    if (this.io) {
      await this.io.put(input);
      return { key: input.key };
    }
    const { client, bucket } = this.connection();
    await client.send(
      new PutObjectCommand({ Bucket: bucket, Key: input.key, Body: input.body, ContentType: input.contentType }),
    );
    return { key: input.key };
  }

  async signedUrl(key: string): Promise<string> {
    if (this.io) {
      return this.io.signedUrl(key);
    }
    const { client, bucket } = this.connection();
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: SIGNED_URL_SECONDS });
  }

  private connection(): { client: S3Client; bucket: string } {
    this.cached ??= clientFromEnv();
    return this.cached;
  }
}
