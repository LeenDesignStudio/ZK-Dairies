import { Body, Controller, Get, Header, Inject, Param, Post, StreamableFile } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { BillingService } from './billing.service.js';
import { PaymentsService } from './payments.service.js';

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const runSchema = z.object({ date: dateField.optional() });

const adjustmentSchema = z.object({
  customerId: z.string().trim().min(1),
  type: z.enum(['CREDIT', 'DEBIT']),
  amount: z.number().int().positive().max(100_000_000),
  reason: z.string().trim().min(1).max(200),
});

const creditSchema = z.object({
  invoiceId: z.string().trim().min(1),
  amount: z.number().int().positive().max(100_000_000),
  reason: z.string().trim().min(1).max(200),
});

const paymentSchema = z.object({
  customerId: z.string().trim().min(1),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'OTHER']),
  amount: z.number().int().positive().max(100_000_000),
  riderId: z.string().trim().min(1).optional(),
  date: dateField.optional(),
  reference: z.string().trim().max(200).optional(),
  invoiceId: z.string().trim().min(1).optional(),
  proofBase64: z.string().trim().min(1).max(3_000_000).optional(),
  contentType: z.string().trim().max(100).optional(),
});

@Controller('billing')
export class BillingController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}

  @Get()
  @RequirePermission('billing.read')
  async list() {
    const [board, money] = await Promise.all([this.billing.list(), this.payments.summary()]);
    return { ...board, ...money };
  }

  @Post('mode')
  @RequirePermission('billing.write')
  mode(@Body() body: unknown) {
    const input = parseBody(
      z.object({
        customerId: z.string().trim().min(1),
        mode: z.enum(['INVOICE', 'WALLET']),
      }),
      body,
    );
    return this.billing.setMode(input.customerId, input.mode);
  }

  @Post('run')
  @RequirePermission('billing.write')
  run(@Body() body: unknown) {
    const input = parseBody(runSchema, body ?? {});
    return this.billing.run(input.date ?? businessDateIso(new Date()));
  }

  @Post('adjustments')
  @RequirePermission('billing.write')
  adjustment(@Body() body: unknown) {
    return this.billing.adjustment(parseBody(adjustmentSchema, body));
  }

  @Post('adjustments/:id/approve')
  @RequirePermission('billing.write')
  approve(@Param('id') id: string) {
    return this.billing.approve(id);
  }

  @Post('credit-notes')
  @RequirePermission('billing.write')
  creditNote(@Body() body: unknown) {
    return this.billing.creditNote(parseBody(creditSchema, body));
  }

  @Post('payments')
  @RequirePermission('billing.write')
  payment(@Body() body: unknown) {
    return this.payments.record(parseBody(paymentSchema, body));
  }

  @Post('reminders')
  @RequirePermission('billing.write')
  reminders(@Body() body: unknown) {
    const input = parseBody(runSchema, body ?? {});
    return this.payments.remind(input.date ?? businessDateIso(new Date()));
  }

  @Get('invoices/:id/pdf')
  @RequirePermission('billing.read')
  @Header('content-type', 'application/pdf')
  async pdf(@Param('id') id: string): Promise<StreamableFile> {
    return new StreamableFile(await this.billing.pdf(id));
  }
}
