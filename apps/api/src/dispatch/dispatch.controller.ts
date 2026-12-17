import { BadRequestException, Body, Controller, Get, Header, Inject, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { DispatchService, parseDate } from './dispatch.service.js';

const slotSchema = z.enum(['MORNING', 'EVENING']);

const runSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: slotSchema,
});

const markSchema = z.object({
  status: z.enum(['DELIVERED', 'FAILED']),
  reason: z.string().trim().max(200).nullable().optional(),
  qty: z.number().int().positive().optional(),
});

@Controller('dispatch')
export class DispatchController {
  constructor(@Inject(DispatchService) private readonly dispatch: DispatchService) {}

  @Get()
  @RequirePermission('deliveries.read')
  board(@Query('date') date: string | undefined, @Query('slot') slot: string | undefined) {
    const parsed = slotSchema.safeParse(slot ?? 'MORNING');
    if (!parsed.success) {
      throw new BadRequestException('slot: invalid');
    }
    return this.dispatch.board(parseDate(date), parsed.data);
  }

  @Post('auto')
  @RequirePermission('deliveries.write')
  auto(@Body() body: unknown) {
    const input = parseBody(runSchema, body);
    return this.dispatch.auto(input.date, input.slot);
  }

  @Post('routes')
  @RequirePermission('deliveries.write')
  routes(@Body() body: unknown) {
    const input = parseBody(runSchema.extend({ riderId: z.string().trim().min(1).max(64).optional() }), body);
    return this.dispatch.build(input.date, input.slot, input.riderId);
  }

  @Post('stops/:id')
  @RequirePermission('deliveries.write')
  mark(@Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(markSchema, body);
    return this.dispatch.markStop(id, input.status, input.reason ?? null, input.qty ?? null);
  }

  @Get('manifests')
  @RequirePermission('deliveries.read')
  manifests(@Query('date') date: string | undefined, @Query('slot') slot: string | undefined) {
    const parsed = slotSchema.safeParse(slot ?? 'MORNING');
    if (!parsed.success) {
      throw new BadRequestException('slot: invalid');
    }
    return this.dispatch.manifests(parseDate(date), parsed.data);
  }

  @Get('manifests/:id/pdf')
  @RequirePermission('deliveries.read')
  @Header('Content-Type', 'application/pdf')
  async pdf(@Param('id') id: string): Promise<StreamableFile> {
    const bytes = await this.dispatch.pdf(id);
    return new StreamableFile(bytes, {
      type: 'application/pdf',
      disposition: `inline; filename="manifest-${id}.pdf"`,
    });
  }
}
