import { StreamableFile } from '@nestjs/common';
import { type StaffRequest } from './actor.js';
import { FleetService } from './fleet.service.js';
import { OpsService } from './ops.service.js';
export declare class FleetController {
    private readonly fleet;
    private readonly ops;
    constructor(fleet: FleetService, ops: OpsService);
    mapTile(z: string, x: string, y: string): Promise<StreamableFile>;
    live(): Promise<import("./fleet.service.js").LiveRider[]>;
    map(): {
        attribution: string;
    };
    riders(): Promise<import("./fleet.service.js").RiderRow[]>;
    addRider(body: unknown): Promise<{
        id: string;
    }>;
    rider(id: string): Promise<{
        id: string;
        name: string;
        phone: string;
        active: boolean;
        payoutRatePaisa: number;
        devices: {
            id: string;
            deviceId: string;
            approved: boolean;
        }[];
        shifts: {
            id: string;
            startedAt: string;
            endedAt: string | null;
        }[];
        routes: {
            id: string;
            slot: string;
            stops: number;
        }[];
        payout: {
            expected: number;
            collected: number;
            handed: number;
            variance: number;
            closed: boolean;
        } | null;
        reports: {
            id: string;
            kind: string;
            body: string;
            at: string;
        }[];
    }>;
    editRider(id: string, body: unknown): Promise<{
        id: string;
    }>;
    tellDelay(id: string): Promise<{
        id: string;
        told: number;
    }>;
    devices(): Promise<{
        waiting: import("./fleet.service.js").DeviceRow[];
        approved: import("./fleet.service.js").DeviceRow[];
    }>;
    decideDevice(id: string, body: unknown, request: StaffRequest): Promise<{
        id: string;
        state: import("./fleet.service.js").DeviceRow["state"];
    }>;
    payouts(from?: string, to?: string): Promise<{
        from: string;
        to: string;
        rows: import("./fleet.service.js").PayoutRow[];
    }>;
    payoutExtras(body: unknown): Promise<{
        riderId: string;
        total: number;
    }>;
    pay(body: unknown, request: StaffRequest): Promise<{
        paid: number;
        total: number;
    }>;
    reports(): Promise<{
        id: string;
        rider: string;
        kind: string;
        body: string;
        at: string;
    }[]>;
}
//# sourceMappingURL=fleet.controller.d.ts.map