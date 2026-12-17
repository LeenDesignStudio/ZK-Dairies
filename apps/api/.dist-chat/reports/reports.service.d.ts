import { PrismaClient } from '@zk/db';
import { type ReportName, type ReportTable } from './metrics.js';
export type TodayReport = {
    date: string;
    delivered: number;
    failed: number;
    missed: number;
    active: number;
    invoiced: number;
    collected: number;
    outstanding: number;
    openTickets: number;
};
export declare class ReportsService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    today(date: string): Promise<TodayReport>;
    table(name: ReportName, from: string, to: string): Promise<ReportTable>;
    private deliveries;
    private subscribers;
    private revenue;
    private aged;
    private reconciliation;
    private stock;
    private tickets;
    private wallets;
    private topups;
    private credits;
    private cohorts;
    private demand;
    private performance;
    private products;
    private collections;
    private methods;
}
//# sourceMappingURL=reports.service.d.ts.map