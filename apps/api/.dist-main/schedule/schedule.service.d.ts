import { PrismaClient } from '@zk/db';
import { type SlotName } from './plan.js';
export declare class ScheduleService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    private closures;
    /** Dates on which nothing runs anywhere. */
    holidays(from?: string): Promise<string[]>;
    private changeCutoff;
    private windowDays;
    /** Move scheduled prices into place. Days already delivered keep the price they were delivered at. */
    applyPrices(today: string): Promise<number>;
    generate(now?: Date): Promise<{
        written: number;
    }>;
    setHoliday(date: string, marked: boolean, now?: Date): Promise<string[]>;
    assignRider(id: string, riderId: string | null): Promise<{
        id: string;
        riderId: string | null;
    }>;
    view(now?: Date): Promise<{
        today: string;
        holidays: string[];
        days: {
            date: string;
            pouches: number;
        }[];
        zones: {
            id: string;
            name: string;
        }[];
        riders: {
            id: string;
            name: string;
            zoneIds: string[];
        }[];
        rows: {
            id: string;
            date: string;
            slot: SlotName;
            customer: string;
            phone: string;
            address: string;
            zone: string;
            zoneId: string;
            qty: number;
            unit: string;
            riderId: string | null;
            rider: string | null;
            status: string;
        }[];
    }>;
}
//# sourceMappingURL=schedule.service.d.ts.map