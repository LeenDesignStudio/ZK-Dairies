import { Body, Controller, Delete, Get, Inject, Param, Post, Put, Req } from '@nestjs/common';
import { z } from 'zod';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { HolidaysService } from './holidays.service.js';

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(1).max(80),
  zoneIds: z.array(z.string().min(1)).max(100).default([]),
  slots: z
    .array(z.enum(['MORNING', 'EVENING']))
    .min(1)
    .max(2)
    .transform((slots) => [...new Set(slots)]),
  notify: z.boolean().default(false),
});

@Controller('holidays')
export class HolidaysController {
  constructor(@Inject(HolidaysService) private readonly holidays: HolidaysService) {}

  @Get()
  @RequirePermission('deliveries.read')
  list(): ReturnType<HolidaysService['list']> {
    return this.holidays.list();
  }

  @Post()
  @RequirePermission('deliveries.write')
  async create(@Body() body: unknown): Promise<{ id: string }> {
    const input = parseBody(holidaySchema, body);
    return { ...(await this.holidays.save(input, null)), ...input };
  }

  @Put(':id')
  @RequirePermission('deliveries.write')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: WriteRequest): Promise<{ id: string }> {
    const input = parseBody(holidaySchema, body);
    request.auditBefore = await this.holidays.get(id);
    return { ...(await this.holidays.save(input, id)), ...input };
  }

  @Delete(':id')
  @RequirePermission('deliveries.write')
  async remove(@Param('id') id: string, @Req() request: WriteRequest): Promise<{ id: string }> {
    request.auditBefore = await this.holidays.get(id);
    return this.holidays.remove(id);
  }
}
