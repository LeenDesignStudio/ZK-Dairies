import { PrismaClient } from '@zk/db';
import type { MapsProvider } from '../providers/types.js';
import { RiderAuthService } from '../rider-auth/rider-auth.service.js';
export type RunStop = {
    id: string;
    position: number;
    index: number;
    customerId: string;
    name: string;
    productId: string;
    address: string;
    instructions: string;
    product: string;
    unit: string;
    qty: number;
    status: string;
    reason: string | null;
    doneAt: string | null;
    lat: string;
    lng: string;
    extras: {
        name: string;
        unit: string;
        qty: number;
    }[];
    wallet: number | null;
    cashDue: number;
};
export type LoadLine = {
    productId: string;
    name: string;
    unit: string;
    qty: number;
    taken: number;
};
export type RunRoute = {
    id: string;
    slot: string;
    zones: string[];
    loaded: boolean;
    load: LoadLine[];
    km: number | null;
    stops: RunStop[];
};
export type CashLine = {
    id: string;
    name: string;
    amount: number;
    kind: 'INVOICE' | 'WALLET';
    at: string;
    stop: number | null;
    receipt: string;
};
/** What the rider app reads. Writes are in RunService. */
export declare class RunDayService {
    private readonly prisma;
    private readonly riders;
    private readonly maps;
    private readonly tiles;
    constructor(prisma: PrismaClient, riders: RiderAuthService, maps: MapsProvider);
    home(header: string | undefined): Promise<{
        name: string;
        phone: string;
        zones: string[];
        shiftOpen: boolean;
        startedAt: string | null;
        minutes: number;
        total: number;
        delivered: number;
        failed: number;
        failReason: string | null;
        missed: number;
        skipped: number;
        returned: number;
        onTime: number;
        onTimeRate: number | null;
        rating: number | null;
        collected: number;
        invoiceCash: number;
        walletCash: number;
        handed: number;
        closed: boolean;
        cashExpected: number;
        receivers: {
            id: string;
            name: string;
            role: string;
        }[];
    }>;
    route(header: string | undefined): Promise<RunRoute[]>;
    stop(header: string | undefined, id: string): Promise<RunStop & {
        slot: string;
        proof: string | null;
    }>;
    cash(header: string | undefined): Promise<CashLine[]>;
    profile(header: string | undefined, deviceId: string | undefined): Promise<{
        name: string;
        phone: string;
        since: string;
        zones: string[];
        rating: number | null;
        week: {
            date: string;
            rate: number | null;
        }[];
        delivered: number;
        missed: number;
        handed: number;
        device: {
            model: string | null;
            approved: boolean;
        } | null;
    }>;
    /** A small street map around the stop, as images the phone can keep for later. */
    map(header: string | undefined, id: string): Promise<{
        attribution: string;
        size: number;
        x: number;
        y: number;
        tiles: {
            x: number;
            y: number;
            uri: string;
        }[];
        meters: number | null;
        seconds: number | null;
    }>;
    private travel;
    private tile;
    private routes;
    private cashLines;
    private stars;
    private receivers;
    private rider;
}
/** One line for each product, with the count the rider confirmed once there is one. */
export declare function loadLines(items: readonly {
    productId: string;
    name: string;
    unit: string;
    qty: number;
}[], counts: unknown): LoadLine[];
/** Where the customer sits on their own route, counted from 1. */
export declare function stopIndex(stops: readonly {
    routeId: string;
    customerId: string;
}[], customerId: string): number | null;
export declare function topReason(reasons: readonly (string | null)[]): string | null;
/** Minutes of today's shift. A shift from another day counts as none. */
export declare function shiftMinutes(shift: {
    startedAt: Date;
    endedAt: Date | null;
}, now: Date): number;
//# sourceMappingURL=day.service.d.ts.map