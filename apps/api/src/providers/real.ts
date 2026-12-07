import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { MapsProvider, PushProvider, SmsProvider, StorageProvider } from './types.js';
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

export class GoogleMapsProvider implements MapsProvider {
  readonly name = 'google';
  async geocode(): Promise<{ lat: string; lng: string; formatted: string }> {
    notConfigured();
  }

  async optimiseRoute(): Promise<string[] | null> {
    notConfigured();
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
