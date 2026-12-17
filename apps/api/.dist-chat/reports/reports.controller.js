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
import { BadRequestException, Controller, Get, Header, Inject, NotFoundException, Param, Query, StreamableFile } from '@nestjs/common';
import { businessDateIso, formatPaisa } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { isReportName, spanDays } from './metrics.js';
import { ReportsService } from './reports.service.js';
import { toCsv, toPdf, toXlsx } from './sheet.js';
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const RANGE = 'Pick a start date and an end date';
const LONG = 'Pick a shorter date range';
function exported(name, headers, rows, format) {
    if (format === 'xlsx') {
        return {
            kind: 'xlsx',
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            body: toXlsx(headers, rows),
        };
    }
    if (format === 'pdf') {
        return { kind: 'pdf', type: 'application/pdf', body: toPdf(name, headers, rows) };
    }
    return { kind: 'csv', type: 'text/csv; charset=utf-8', body: Buffer.from(toCsv(headers, rows)) };
}
function cells(table) {
    return {
        headers: table.columns.map((column) => column.key),
        rows: table.rows.map((row) => table.columns.map((column) => {
            const value = row[column.key];
            if (value === null || value === undefined) {
                return '';
            }
            if (column.kind === 'money' && typeof value === 'number') {
                return formatPaisa(value, 'en');
            }
            return String(value);
        })),
    };
}
let ReportsController = class ReportsController {
    reports;
    constructor(reports) {
        this.reports = reports;
    }
    today() {
        return this.reports.today(businessDateIso(new Date()));
    }
    async download(name, from, to, format) {
        const table = await this.report(name, from, to);
        const sheet = cells(table);
        const file = exported(name, sheet.headers, sheet.rows, format);
        return new StreamableFile(file.body, { type: file.type, disposition: `attachment; filename="${name}.${file.kind}"` });
    }
    report(name, from, to) {
        if (!isReportName(name)) {
            throw new NotFoundException('That report does not exist');
        }
        const parsed = z.object({ from: dateField, to: dateField }).safeParse({ from, to });
        if (!parsed.success || parsed.data.from > parsed.data.to) {
            throw new BadRequestException(RANGE);
        }
        if (spanDays(parsed.data.from, parsed.data.to) > 366) {
            throw new BadRequestException(LONG);
        }
        return this.reports.table(name, parsed.data.from, parsed.data.to);
    }
};
__decorate([
    Get('today'),
    RequirePermission('dashboard.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ReportsController.prototype, "today", null);
__decorate([
    Get(':name/export'),
    RequirePermission('dashboard.read'),
    Header('cache-control', 'no-store'),
    __param(0, Param('name')),
    __param(1, Query('from')),
    __param(2, Query('to')),
    __param(3, Query('format')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], ReportsController.prototype, "download", null);
__decorate([
    Get(':name'),
    RequirePermission('dashboard.read'),
    __param(0, Param('name')),
    __param(1, Query('from')),
    __param(2, Query('to')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], ReportsController.prototype, "report", null);
ReportsController = __decorate([
    Controller('reports'),
    __param(0, Inject(ReportsService)),
    __metadata("design:paramtypes", [ReportsService])
], ReportsController);
export { ReportsController };
//# sourceMappingURL=reports.controller.js.map