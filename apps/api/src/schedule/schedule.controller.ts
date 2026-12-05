import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { ScheduleService } from './schedule.service.js';

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marked: z.boolean(),
});

const riderSchema = z.object({
  riderId: z.string().min(1).nullable(),
});

@Controller('deliveries')
export class ScheduleController {
  constructor(@Inject(ScheduleService) private readonly schedule: ScheduleService) {}

  @Get()
  @RequirePermission('deliveries.read')
  view(): ReturnType<ScheduleService['view']> {
    return this.schedule.view();
  }

  @Post('generate')
  @RequirePermission('deliveries.write')
  generate(): ReturnType<ScheduleService['generate']> {
    return this.schedule.generate();
  }

  @Post('holidays')
  @RequirePermission('deliveries.write')
  holiday(@Body() body: unknown): ReturnType<ScheduleService['setHoliday']> {
    const input = parseBody(holidaySchema, body);
    return this.schedule.setHoliday(input.date, input.marked);
  }

  @Patch(':id')
  @RequirePermission('deliveries.write')
  assign(@Param('id') id: string, @Body() body: unknown): ReturnType<ScheduleService['assignRider']> {
    const input = parseBody(riderSchema, body);
    return this.schedule.assignRider(id, input.riderId);
  }
}
