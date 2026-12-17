import type { EmailProvider, MapsProvider, PushProvider, SmsProvider, StorageProvider } from './types.js';
export { MetaWhatsAppProvider } from './meta-whatsapp.js';
type StoredObject = {
    key: string;
    body: Uint8Array;
    contentType: string;
};
export type S3Io = {
    put(input: StoredObject): Promise<void>;
    signedUrl(key: string): Promise<string>;
};
export declare class GatewaySmsProvider implements SmsProvider {
    readonly name = "gateway";
    send(): Promise<{
        id: string;
    }>;
}
export declare class GatewayEmailProvider implements EmailProvider {
    readonly name = "gateway";
    send(): Promise<{
        id: string;
    }>;
}
export declare class GoogleMapsProvider implements MapsProvider {
    private readonly key?;
    private readonly fetchImpl;
    readonly name = "google";
    private mapSession;
    constructor(key?: string | undefined, fetchImpl?: typeof fetch);
    geocode(address: string): Promise<{
        lat: string;
        lng: string;
        formatted: string;
    }>;
    optimiseRoute(input: {
        origin: {
            lat: string;
            lng: string;
        };
        stops: {
            id: string;
            lat: string;
            lng: string;
        }[];
    }): Promise<string[] | null>;
    eta(input: {
        origin: {
            lat: string;
            lng: string;
        };
        destination: {
            lat: string;
            lng: string;
        };
    }): Promise<import("./types.js").TravelEstimate | null>;
    attribution(): string;
    tile(z: number, x: number, y: number): Promise<{
        body: Uint8Array;
        contentType: string;
    }>;
    private session;
    private requireKey;
    private getJson;
}
export declare class S3StorageProvider implements StorageProvider {
    private readonly io?;
    readonly name = "s3";
    private cached;
    constructor(io?: S3Io | undefined);
    put(input: StoredObject): Promise<{
        key: string;
    }>;
    signedUrl(key: string): Promise<string>;
    private connection;
}
export declare class GatewayPushProvider implements PushProvider {
    readonly name = "gateway";
    send(): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=real.d.ts.map