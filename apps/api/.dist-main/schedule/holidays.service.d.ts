import { PrismaClient } from '@zk/db';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
import { type NoticeState } from './holidays.js';
import { type SlotName } from './plan.js';
import { ScheduleService } from './schedule.service.js';
export declare const HOLIDAY_TEMPLATE = "holiday_notice";
export type HolidayInput = {
    date: string;
    name: string;
    zoneIds: string[];
    slots: SlotName[];
    notify: boolean;
};
export type HolidayView = HolidayInput & {
    id: string;
    zones: string[];
    notice: NoticeState;
    noticeOn: string;
    past: boolean;
};
export declare class HolidaysService {
    private readonly prisma;
    private readonly schedule;
    private readonly whatsapp;
    constructor(prisma: PrismaClient, schedule: ScheduleService, whatsapp: WhatsAppOutbound);
    list(now?: Date): Promise<{
        today: string;
        rows: HolidayView[];
        zones: {
            id: string;
            name: string;
        }[];
        templateReady: boolean;
    }>;
    get(id: string): Promise<HolidayInput>;
    save(input: HolidayInput, id: string | null, now?: Date): Promise<{
        id: string;
    }>;
    remove(id: string, now?: Date): Promise<{
        id: string;
    }>;
    /** Runs every hour. Waits for quiet hours to end and for the template to be approved. */
    notifyDue(now?: Date): Promise<{
        sent: number;
    }>;
    private tell;
    /** A new date is news, so a moved holiday is told again. */
    private change;
    private quiet;
}
//# sourceMappingURL=holidays.service.d.ts.map