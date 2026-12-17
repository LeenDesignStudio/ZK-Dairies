import { StreamableFile } from '@nestjs/common';
import { type ReportTable } from './metrics.js';
import { ReportsService } from './reports.service.js';
export declare class ReportsController {
    private readonly reports;
    constructor(reports: ReportsService);
    today(): Promise<import("./reports.service.js").TodayReport>;
    download(name: string, from: string | undefined, to: string | undefined, format: string | undefined): Promise<StreamableFile>;
    report(name: string, from: string | undefined, to: string | undefined): Promise<ReportTable>;
}
//# sourceMappingURL=reports.controller.d.ts.map