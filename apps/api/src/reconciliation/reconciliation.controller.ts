import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { ReconciliationService } from './reconciliation.service.js';

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const closeSchema = z.object({
  date: dateField,
  riderId: z.string().trim().min(1),
  handed: z.number().int().min(0).max(100_000_000),
  reason: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
});

const correctSchema = z.object({
  handed: z.number().int().min(0).max(100_000_000),
  reason: z.string().trim().min(1).max(200),
  note: z.string().trim().max(500).optional(),
});

@Controller('reconciliation')
export class ReconciliationController {
  constructor(@Inject(ReconciliationService) private readonly reconciliation: ReconciliationService) {}

  @Get()
  @RequirePermission('billing.read')
  day(@Query('date') date: string | undefined) {
    const parsed = dateField.safeParse(date);
    if (!parsed.success) {
      return this.reconciliation.day(businessDateIso(new Date()));
    }
    return this.reconciliation.day(parsed.data);
  }

  @Post('close')
  @RequirePermission('billing.write')
  close(@Body() body: unknown, @Req() request: { user: AuthUser }) {
    const input = parseBody(closeSchema, body);
    return this.reconciliation.close(
      { date: input.date, riderId: input.riderId, handed: input.handed, reason: input.reason ?? '', note: input.note ?? '' },
      request.user,
    );
  }

  @Patch(':id')
  @RequirePermission('billing.read')
  correct(@Param('id') id: string, @Body() body: unknown, @Req() request: { user: AuthUser }) {
    const input = parseBody(correctSchema, body);
    return this.reconciliation.correct(id, { handed: input.handed, reason: input.reason, note: input.note ?? '' }, request.user);
  }
}
