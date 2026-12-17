import { Body, Controller, Get, Header, Inject, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { BillingService } from './billing.service.js';
import { InvoicesService } from './invoices.service.js';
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

const pageSchema = z.object({
  filter: z.enum(['ALL', 'UNPAID', 'OVERDUE', 'PAID']).default('ALL'),
  q: z.string().trim().max(100).optional(),
  week: dateField.optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const rejectSchema = z.object({ reason: z.string().trim().min(1).max(200) });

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
    @Inject(InvoicesService) private readonly invoices: InvoicesService,
  ) {}

  @Get()
  @RequirePermission('billing.read')
  async list() {
    const [board, money, stats, proofs] = await Promise.all([
      this.billing.list(),
      this.payments.summary(),
      this.invoices.stats(),
      this.invoices.proofs(),
    ]);
    return { ...board, ...money, stats, proofs };
  }

  @Get('invoices')
  @RequirePermission('billing.read')
  page(@Query() query: unknown) {
    return this.invoices.page(parseBody(pageSchema, query));
  }

  @Get('invoices/:id')
  @RequirePermission('billing.read')
  invoice(@Param('id') id: string) {
    return this.invoices.detail(id);
  }

  @Post('invoices/:id/send')
  @RequirePermission('billing.write')
  sendInvoice(@Param('id') id: string) {
    return this.invoices.send(id);
  }

  @Get('payers')
  @RequirePermission('billing.read')
  payers(@Query('q') q: string | undefined, @Query('id') id: string | undefined) {
    return this.invoices.payers((q ?? '').slice(0, 100), id?.slice(0, 64));
  }

  @Get('preview')
  @RequirePermission('billing.read')
  preview(@Query() query: unknown) {
    return this.billing.preview(parseBody(runSchema, query).date ?? businessDateIso(new Date()));
  }

  @Get('payments/:id/proof')
  @RequirePermission('billing.read')
  proof(@Param('id') id: string) {
    return this.invoices.proofUrl(id);
  }

  @Post('payments/:id/approve')
  @RequirePermission('billing.write')
  approveProof(@Param('id') id: string) {
    return this.invoices.approve(id);
  }

  @Post('payments/:id/reject')
  @RequirePermission('billing.write')
  rejectProof(@Param('id') id: string, @Body() body: unknown) {
    return this.invoices.reject(id, parseBody(rejectSchema, body).reason);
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
    return this.invoices.creditNote(parseBody(creditSchema, body));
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
