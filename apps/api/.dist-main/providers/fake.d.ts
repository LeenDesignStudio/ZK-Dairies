import type { EmailProvider, MapsProvider, MaskProvider, PushProvider, SmsProvider, StorageProvider, WhatsAppButtons, WhatsAppFlow, WhatsAppList, WhatsAppOutbound, WhatsAppProvider, WhatsAppTemplate, WhatsAppText } from './types.js';
export type StoredWhatsApp = {
    id: string;
} & WhatsAppOutbound;
export declare class FakeWhatsAppProvider implements WhatsAppProvider {
    readonly name = "fake";
    readonly sent: StoredWhatsApp[];
    send(input: WhatsAppOutbound): Promise<{
        id: string;
    }>;
    sendText(input: WhatsAppText): Promise<{
        id: string;
    }>;
    sendTemplate(input: WhatsAppTemplate): Promise<{
        id: string;
    }>;
    sendButtons(input: WhatsAppButtons): Promise<{
        id: string;
    }>;
    sendList(input: WhatsAppList): Promise<{
        id: string;
    }>;
    sendFlow(input: WhatsAppFlow): Promise<{
        id: string;
    }>;
}
export declare class FakeSmsProvider implements SmsProvider {
    readonly name = "fake";
    readonly sent: {
        id: string;
        to: string;
        body: string;
    }[];
    send(input: {
        to: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
export declare class FakeEmailProvider implements EmailProvider {
    readonly name = "fake";
    readonly sent: {
        id: string;
        to: string;
        subject: string;
        body: string;
    }[];
    send(input: {
        to: string;
        subject: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
export declare class FakeMapsProvider implements MapsProvider {
    private readonly fetchImpl;
    readonly name = "fake";
    readonly queries: string[];
    constructor(fetchImpl?: typeof fetch);
    geocode(address: string): Promise<{
        lat: string;
        lng: string;
        formatted: string;
    }>;
    optimiseRoute(): Promise<string[] | null>;
    eta(input: {
        origin: {
            lat: string;
            lng: string;
        };
        destination: {
            lat: string;
            lng: string;
        };
    }): Promise<{
        seconds: number;
        meters: number;
    } | null>;
    attribution(): string;
    tile(z: number, x: number, y: number): Promise<{
        body: Uint8Array;
        contentType: string;
    }>;
}
export declare class FakeStorageProvider implements StorageProvider {
    readonly name = "fake";
    readonly files: Map<string, {
        body: Uint8Array;
        contentType: string;
    }>;
    put(input: {
        key: string;
        body: Uint8Array;
        contentType: string;
    }): Promise<{
        key: string;
    }>;
    signedUrl(key: string): Promise<string>;
}
export declare const MASKED_NUMBER = "+922100000000";
export declare class FakeMaskProvider implements MaskProvider {
    readonly name = "fake";
    readonly calls: {
        from: string;
        to: string;
    }[];
    mask(input: {
        from: string;
        to: string;
    }): Promise<{
        number: string;
    }>;
}
export declare class LiveMaskProvider implements MaskProvider {
    readonly name = "live";
    mask(): Promise<{
        number: string;
    }>;
}
export declare class FakePushProvider implements PushProvider {
    readonly name = "fake";
    readonly sent: {
        id: string;
        token: string;
        title: string;
        body: string;
    }[];
    send(input: {
        token: string;
        title: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=fake.d.ts.map