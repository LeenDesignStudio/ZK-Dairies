import { Body, Controller, Get, Inject, Post, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { InventoryService, parseInventoryDate } from './inventory.service.js';

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const receiveSchema = z.object({
  date: dateField,
  productId: z.string().trim().min(1),
  qty: z.number().int().positive().max(100000),
  expiry: dateField,
  source: z.string().trim().min(1).max(120),
});

const moveSchema = z.object({
  type: z.enum(['RETURN', 'WASTE']),
  productId: z.string().trim().min(1),
  qty: z.number().int().positive().max(100000),
  date: dateField,
  batchId: z.string().trim().min(1).optional(),
  note: z.string().trim().max(120).optional(),
});

const temperatureSchema = z.object({
  temperature: z.string().regex(/^-?\d+(\.\d{1,2})?$/),
  location: z.string().trim().min(1).max(120),
  recordedAt: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), 'invalid')
    .optional(),
  batchId: z.string().trim().min(1).optional(),
});

@Controller('inventory')
export class InventoryController {
  constructor(@Inject(InventoryService) private readonly inventory: InventoryService) {}

  @Get()
  @RequirePermission('inventory.read')
  board(@Query('date') date: string | undefined) {
    return this.inventory.board(parseInventoryDate(date));
  }

  @Post('batches')
  @RequirePermission('inventory.write')
  receive(@Body() body: unknown, @Req() request: { user: AuthUser }) {
    return this.inventory.receive(parseBody(receiveSchema, body), request.user.id);
  }

  @Post('movements')
  @RequirePermission('inventory.write')
  move(@Body() body: unknown, @Req() request: { user: AuthUser }) {
    return this.inventory.move(parseBody(moveSchema, body), request.user.id);
  }

  @Post('temperatures')
  @RequirePermission('inventory.write')
  temperature(@Body() body: unknown, @Req() request: { user: AuthUser }) {
    return this.inventory.temperature(parseBody(temperatureSchema, body), request.user.id);
  }
}
