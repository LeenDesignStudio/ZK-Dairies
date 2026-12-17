import { PrismaClient } from '@zk/db';
import { ScheduleService } from '../schedule/schedule.service.js';
import { AccountsService } from './accounts.service.js';
import { type ImportIssue } from './import-csv.js';
export type ImportReport = {
    dryRun: boolean;
    created: number;
    ready: {
        row: number;
        name: string;
        phone: string;
        zone: string;
        product: string;
    }[];
    errors: ImportIssue[];
    existing: ImportIssue[];
    /** The rows that were left out, as a CSV to fix and upload again. */
    errorReport: string;
};
export declare class ImportService {
    private readonly prisma;
    private readonly schedule;
    private readonly accounts;
    constructor(prisma: PrismaClient, schedule: ScheduleService, accounts: AccountsService);
    run(csv: string, dryRun: boolean, now?: Date): Promise<ImportReport>;
}
//# sourceMappingURL=import.service.d.ts.map