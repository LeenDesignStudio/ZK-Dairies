import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { etaFromMatrix, orderFromDirections, pointFromGeocode, readJson, sessionFromBody } from './google-maps.js';
import type { EmailProvider, MapsProvider, PushProvider, SmsProvider, StorageProvider } from './types.js';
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

export class GatewaySmsProvider implements SmsProvider {
  readonly name = 'gateway';
  async send(): Promise<{ id: string }> {
    notConfigured();
  }
}

export class GatewayEmailProvider implements EmailProvider {
  readonly name = 'gateway';
  async send(): Promise<{ id: string }> {
    notConfigured();
  }
}

export class GoogleMapsProvider implements MapsProvider {
  readonly name = 'google';
  private mapSession: string | null = null;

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

export class GatewayPushProvider implements PushProvider {
  readonly name = 'gateway';
  async send(): Promise<{ id: string }> {
    notConfigured();
  }
}
