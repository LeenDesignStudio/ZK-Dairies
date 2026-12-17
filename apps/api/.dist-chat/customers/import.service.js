var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@zk/db';
import { toCsv } from '../reports/sheet.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { AccountsService, zoneShape } from './accounts.service.js';
import { planImport } from './import-csv.js';
let ImportService = class ImportService {
    prisma;
    schedule;
    accounts;
    constructor(prisma, schedule, accounts) {
        this.prisma = prisma;
        this.schedule = schedule;
        this.accounts = accounts;
    }
    async run(csv, dryRun, now = new Date()) {
        const [zones, products, customers, earliest] = await Promise.all([
            this.prisma.zone.findMany(),
            this.prisma.product.findMany(),
            this.prisma.customer.findMany({ select: { phone: true } }),
            this.accounts.earliest(now),
        ]);
        const plan = planImport(csv, {
            zones: zones.map(zoneShape),
            products,
            phones: new Set(customers.map((customer) => customer.phone)),
            earliest,
        });
        const report = {
            ready: plan.ready.map((row) => ({ row: row.row, name: row.name, phone: row.phone, zone: row.zoneName, product: row.productLabel })),
            errors: plan.errors,
            existing: plan.existing,
            errorReport: toCsv(['row', 'phone', 'problem'], [...plan.errors, ...plan.existing].map((issue) => [String(issue.row), issue.phone, issue.message])),
        };
        if (dryRun || plan.ready.length === 0) {
            return { dryRun, created: 0, ...report };
        }
        try {
            await this.prisma.$transaction(async (tx) => {
                for (const row of plan.ready) {
                    await this.accounts.save(tx, row);
                }
            }, { timeout: 120_000 });
        }
        catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new BadRequestException('A phone in this file was saved by someone else. Check the file and try again.');
            }
            throw error;
        }
        await this.schedule.generate();
        return { dryRun: false, created: plan.ready.length, ...report };
    }
};
ImportService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(ScheduleService)),
    __param(2, Inject(AccountsService)),
    __metadata("design:paramtypes", [PrismaClient,
        ScheduleService,
        AccountsService])
], ImportService);
export { ImportService };
//# sourceMappingURL=import.service.js.map