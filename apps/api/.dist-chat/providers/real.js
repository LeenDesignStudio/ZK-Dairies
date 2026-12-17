import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { etaFromMatrix, orderFromDirections, pointFromGeocode, readJson, sessionFromBody } from './google-maps.js';
export { MetaWhatsAppProvider } from './meta-whatsapp.js';
const SIGNED_URL_SECONDS = 900;
function clientFromEnv() {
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
function notConfigured() {
    throw new Error('not configured');
}
export class GatewaySmsProvider {
    name = 'gateway';
    async send() {
        notConfigured();
    }
}
export class GatewayEmailProvider {
    name = 'gateway';
    async send() {
        notConfigured();
    }
}
export class GoogleMapsProvider {
    key;
    fetchImpl;
    name = 'google';
    mapSession = null;
    constructor(key, fetchImpl = fetch) {
        this.key = key;
        this.fetchImpl = fetchImpl;
    }
    async geocode(address) {
        const body = await this.getJson('https://maps.googleapis.com/maps/api/geocode/json', { address });
        const point = pointFromGeocode(body);
        if (!point) {
            throw new Error('not configured');
        }
        return point;
    }
    async optimiseRoute(input) {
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
    async eta(input) {
        const body = await this.getJson('https://maps.googleapis.com/maps/api/distancematrix/json', {
            origins: `${input.origin.lat},${input.origin.lng}`,
            destinations: `${input.destination.lat},${input.destination.lng}`,
        });
        return etaFromMatrix(body);
    }
    attribution() {
        return 'Google';
    }
    async tile(z, x, y) {
        const session = await this.session();
        const response = await this.fetchImpl(`https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(this.requireKey())}`);
        if (!response.ok) {
            throw new Error('not configured');
        }
        return { body: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'image/jpeg' };
    }
    async session() {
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
    requireKey() {
        if (!this.key) {
            throw new Error('not configured');
        }
        return this.key;
    }
    async getJson(url, query) {
        const params = new URLSearchParams({ ...query, key: this.requireKey() });
        const response = await this.fetchImpl(`${url}?${params.toString()}`);
        if (!response.ok) {
            throw new Error('not configured');
        }
        return readJson(response);
    }
}
export class S3StorageProvider {
    io;
    name = 's3';
    cached;
    constructor(io) {
        this.io = io;
    }
    async put(input) {
        if (this.io) {
            await this.io.put(input);
            return { key: input.key };
        }
        const { client, bucket } = this.connection();
        await client.send(new PutObjectCommand({ Bucket: bucket, Key: input.key, Body: input.body, ContentType: input.contentType }));
        return { key: input.key };
    }
    async signedUrl(key) {
        if (this.io) {
            return this.io.signedUrl(key);
        }
        const { client, bucket } = this.connection();
        return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: SIGNED_URL_SECONDS });
    }
    connection() {
        this.cached ??= clientFromEnv();
        return this.cached;
    }
}
export class GatewayPushProvider {
    name = 'gateway';
    async send() {
        notConfigured();
    }
}
//# sourceMappingURL=real.js.map