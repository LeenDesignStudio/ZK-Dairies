import { PrismaClient } from '@zk/db';
import { NotifyService } from '../notify/notify.service.js';
export type LiveRider = {
    id: string;
    name: string;
    zones: {
        id: string;
        name: string;
    }[];
    cashPaisa: number;
    lat: string | null;
    lng: string | null;
    at: string | null;
    delivered: number;
    failed: number;
    open: number;
    lateMinutes: number | null;
    customersTold: boolean;
};
export type RiderRow = {
    id: string;
    name: string;
    phone: string;
    active: boolean;
    zones: string[];
    zoneIds: string[];
    slots: string[];
    ratePaisa: number;
    today: {
        stops: number;
        slot: string | null;
    };
    state: 'ON_RUN' | 'OFF_DUTY' | 'INACTIVE';
};
export type DeviceRow = {
    id: string;
    riderId: string;
    rider: string;
    model: string | null;
    platform: string | null;
    deviceId: string;
    requestedAt: string;
    place: string | null;
    approvedBy: {
        name: string;
        role: string;
    } | null;
    lastSeenAt: string | null;
    state: 'WAITING' | 'ACTIVE' | 'REVOKED' | 'REJECTED';
};
export type PayoutRow = {
    riderId: string;
    rider: string;
    zoneIds: string[];
    deliveries: number;
    ratePaisa: number;
    bonus: number;
    deductions: number;
    total: number;
    status: 'DUE' | 'PAID';
};
export declare class FleetService {
    private readonly prisma;
    private readonly notify;
    constructor(prisma: PrismaClient, notify: NotifyService);
    live(now?: Date): Promise<LiveRider[]>;
    /** Tell everyone still waiting on a late rider. Each customer hears about it once a day. */
    tellDelay(id: string, now?: Date): Promise<{
        id: string;
        told: number;
    }>;
    private toldToday;
    riders(now?: Date): Promise<RiderRow[]>;
    addRider(body: unknown): Promise<{
        id: string;
    }>;
    /** A rider who is switched off is signed out as well. */
    editRider(id: string, body: unknown): Promise<{
        id: string;
    }>;
    devices(): Promise<{
        waiting: DeviceRow[];
        approved: DeviceRow[];
    }>;
    /** A rejected or revoked device cannot sign in again, and the sessions it holds stop refreshing. */
    decideDevice(id: string, body: unknown, actorId: string, now?: Date): Promise<{
        id: string;
        state: DeviceRow['state'];
    }>;
    payouts(query: {
        from?: string;
        to?: string;
    }, now?: Date): Promise<{
        from: string;
        to: string;
        rows: PayoutRow[];
    }>;
    setExtras(body: unknown): Promise<{
        riderId: string;
        total: number;
    }>;
    /** Freeze each rider's figures for the period and record who paid them. The cash itself is handed over outside the system. */
    pay(body: unknown, actorId: string): Promise<{
        paid: number;
        total: number;
    }>;
    private payoutRows;
    private writePayout;
    private saving;
}
//# sourceMappingURL=fleet.service.d.ts.map