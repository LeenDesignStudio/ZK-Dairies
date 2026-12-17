import { ScheduleService } from './schedule.service.js';
export declare class ScheduleController {
    private readonly schedule;
    constructor(schedule: ScheduleService);
    view(): ReturnType<ScheduleService['view']>;
    generate(): ReturnType<ScheduleService['generate']>;
    holiday(body: unknown): ReturnType<ScheduleService['setHoliday']>;
    assign(id: string, body: unknown): ReturnType<ScheduleService['assignRider']>;
}
//# sourceMappingURL=schedule.controller.d.ts.map