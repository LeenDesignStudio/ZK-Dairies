export type WhatsAppText = {
    to: string;
    body: string;
};
export type WhatsAppTemplate = {
    to: string;
    name: string;
    language: string;
    variables: string[];
};
export type WhatsAppButton = {
    id: string;
    title: string;
};
export type WhatsAppButtons = {
    to: string;
    body: string;
    buttons: WhatsAppButton[];
};
export type WhatsAppListRow = {
    id: string;
    title: string;
    description?: string;
};
export type WhatsAppList = {
    to: string;
    body: string;
    button: string;
    sections: {
        title: string;
        rows: WhatsAppListRow[];
    }[];
};
export type WhatsAppFlow = {
    to: string;
    body: string;
    flowId: string;
    flowToken: string;
    cta: string;
};
export type WhatsAppOutbound = ({
    kind: 'text';
} & WhatsAppText) | ({
    kind: 'template';
} & WhatsAppTemplate) | ({
    kind: 'buttons';
} & WhatsAppButtons) | ({
    kind: 'list';
} & WhatsAppList) | ({
    kind: 'flow';
} & WhatsAppFlow);
export interface WhatsAppProvider {
    readonly name: string;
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
export interface SmsProvider {
    readonly name: string;
    send(input: {
        to: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
export interface EmailProvider {
    readonly name: string;
    send(input: {
        to: string;
        subject: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
export type GeoPoint = {
    lat: string;
    lng: string;
    formatted: string;
};
export type RouteStopPoint = {
    id: string;
    lat: string;
    lng: string;
};
export type TravelEstimate = {
    seconds: number;
    meters: number;
};
export type MapTile = {
    body: Uint8Array;
    contentType: string;
};
export interface MapsProvider {
    readonly name: string;
    geocode(address: string): Promise<GeoPoint>;
    /** Road order of the stop ids, or null when this provider has no route API. */
    optimiseRoute(input: {
        origin: {
            lat: string;
            lng: string;
        };
        stops: RouteStopPoint[];
    }): Promise<string[] | null>;
    /** Travel time from the rider to the stop. Null when the points cannot be measured. */
    eta(input: {
        origin: {
            lat: string;
            lng: string;
        };
        destination: {
            lat: string;
            lng: string;
        };
    }): Promise<TravelEstimate | null>;
    attribution(): string;
    tile(z: number, x: number, y: number): Promise<MapTile>;
}
export interface StorageProvider {
    readonly name: string;
    put(input: {
        key: string;
        body: Uint8Array;
        contentType: string;
    }): Promise<{
        key: string;
    }>;
    signedUrl(key: string): Promise<string>;
}
export interface PushProvider {
    readonly name: string;
    send(input: {
        token: string;
        title: string;
        body: string;
    }): Promise<{
        id: string;
    }>;
}
/** A proxy number the rider dials. The customer's number is not returned. */
export interface MaskProvider {
    readonly name: string;
    mask(input: {
        from: string;
        to: string;
    }): Promise<{
        number: string;
    }>;
}
//# sourceMappingURL=types.d.ts.map