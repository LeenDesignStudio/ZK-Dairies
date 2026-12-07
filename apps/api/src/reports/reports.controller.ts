import { BadRequestException, Controller, Get, Header, Inject, NotFoundException, Param, Query, StreamableFile } from '@nestjs/common';
import { businessDateIso, formatPaisa } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { isReportName, spanDays, type ReportTable } from './metrics.js';
import { ReportsService } from './reports.service.js';
import { toCsv, toPdf, toXlsx } from './sheet.js';

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const RANGE = 'Pick a start date and an end date';
const LONG = 'Pick a shorter date range';

function exported(
  name: string,
  headers: string[],
  rows: string[][],
  format: string | undefined,
): { kind: 'csv' | 'xlsx' | 'pdf'; type: string; body: Buffer } {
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

function cells(table: ReportTable): { headers: string[]; rows: string[][] } {
  return {
    headers: table.columns.map((column) => column.key),
    rows: table.rows.map((row) =>
      table.columns.map((column) => {
        const value = row[column.key];
        if (value === null || value === undefined) {
          return '';
        }
        if (column.kind === 'money' && typeof value === 'number') {
          return formatPaisa(value, 'en');
        }
        return String(value);
      }),
    ),
  };
}

@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Get('today')
  @RequirePermission('dashboard.read')
  today() {
    return this.reports.today(businessDateIso(new Date()));
  }

  @Get(':name/export')
  @RequirePermission('dashboard.read')
  @Header('cache-control', 'no-store')
  async download(
    @Param('name') name: string,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('format') format: string | undefined,
  ): Promise<StreamableFile> {
    const table = await this.report(name, from, to);
    const sheet = cells(table);
    const file = exported(name, sheet.headers, sheet.rows, format);
    return new StreamableFile(file.body, { type: file.type, disposition: `attachment; filename="${name}.${file.kind}"` });
  }

  @Get(':name')
  @RequirePermission('dashboard.read')
  report(@Param('name') name: string, @Query('from') from: string | undefined, @Query('to') to: string | undefined) {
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
}
