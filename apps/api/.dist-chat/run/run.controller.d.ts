import { RunDayService } from './day.service.js';
import { RunService } from './run.service.js';
export declare class RunController {
    private readonly run;
    private readonly day;
    constructor(run: RunService, day: RunDayService);
    home(header?: string): Promise<{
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
    shift(header: string | undefined, body: unknown): Promise<{
        id: string;
        open: boolean;
    }>;
    route(header?: string): Promise<import("./day.service.js").RunRoute[]>;
    load(header: string | undefined, body: unknown): Promise<{
        id: string;
    }>;
    stop(header: string | undefined, id: string): Promise<import("./day.service.js").RunStop & {
        slot: string;
        proof: string | null;
    }>;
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
    cashList(header?: string): Promise<import("./day.service.js").CashLine[]>;
    profile(header: string | undefined, device?: string): Promise<{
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
    code(header: string | undefined, id: string): Promise<{
        sent: true;
    }>;
    deliver(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    fail(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    later(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    retry(header: string | undefined, id: string): Promise<{
        id: string;
        status: string;
    }>;
    call(header: string | undefined, id: string): Promise<{
        number: string;
    }>;
    cash(header: string | undefined, body: unknown): Promise<import("./run.service.js").CashResult>;
    topUp(header: string | undefined, body: unknown): Promise<import("./run.service.js").CashResult>;
    location(header: string | undefined, body: unknown): Promise<{
        saved: boolean;
    }>;
    handover(header: string | undefined, body: unknown): Promise<{
        handed: number;
        variance: number;
    }>;
    report(header: string | undefined, body: unknown): Promise<{
        id: string;
        phone: string | null;
    }>;
}
//# sourceMappingURL=run.controller.d.ts.map