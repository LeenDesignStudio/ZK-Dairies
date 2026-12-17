import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor, type StaffRequest } from './actor.js';
import { AnalyticsService } from './analytics.service.js';
import { CustomerDeskService } from './customer.service.js';
import { MoneyService } from './money.service.js';
import { OpsService } from './ops.service.js';
import { SegmentService } from './segment.service.js';

@Controller('ops')
export class OpsController {
  constructor(
    @Inject(OpsService) private readonly ops: OpsService,
    @Inject(MoneyService) private readonly money: MoneyService,
    @Inject(CustomerDeskService) private readonly customers: CustomerDeskService,
    @Inject(AnalyticsService) private readonly analytics: AnalyticsService,
    @Inject(SegmentService) private readonly segments: SegmentService,
  ) {}

  @Get('wallets')
  @RequirePermission('billing.read')
  wallets(@Query('q') q?: string) {
    return this.ops.searchWallets(q ?? '');
  }

  @Get('wallet-console')
  @RequirePermission('billing.read')
  console(@Req() request: StaffRequest) {
    return this.money.console(actor(request));
  }

  @Get('wallets/:id')
  @RequirePermission('billing.read')
  wallet(@Param('id') id: string) {
    return this.ops.wallet(id);
  }

  @Get('wallets/:id/ledger')
  @RequirePermission('billing.read')
  ledger(@Param('id') id: string) {
    return this.money.ledger(id);
  }

  @Get('wallets/:id/statement')
  @RequirePermission('billing.read')
  statement(@Param('id') id: string) {
    return this.money.statement(id);
  }

  @Post('wallets/:id/adjustments')
  @RequirePermission('billing.write')
  adjustment(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    return this.ops.requestAdjustment(id, body, actor(request));
  }

  @Post('wallets/:id/refunds')
  @RequirePermission('billing.write')
  refund(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    return this.ops.requestRefund(id, body, actor(request));
  }

  @Post('approvals/:id')
  @RequirePermission('billing.write')
  decide(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    return this.ops.decide(id, body, actor(request));
  }

  @Get('reconciliation')
  @RequirePermission('billing.read')
  reconciliation(@Query('date') date?: string) {
    return this.money.reconciliation(date);
  }

  @Post('settlements')
  @RequirePermission('billing.write')
  settle(@Body() body: unknown) {
    return this.money.settle(body);
  }

  @Post('topups/:id/check')
  @RequirePermission('billing.write')
  checkTopUp(@Param('id') id: string) {
    return this.money.checkTopUp(id);
  }

  @Get('customers/:id')
  @RequirePermission('support.read')
  customer(@Param('id') id: string) {
    return this.customers.view(id);
  }

  @Patch('customers/:id')
  @RequirePermission('support.write')
  editCustomer(@Param('id') id: string, @Body() body: unknown) {
    return this.customers.edit(id, body);
  }

  @Post('customers/:id/pause')
  @RequirePermission('support.write')
  pauseCustomer(@Param('id') id: string, @Body() body: unknown) {
    return this.customers.pause(id, body);
  }

  @Post('customers/:id/resume')
  @RequirePermission('support.write')
  resumeCustomer(@Param('id') id: string) {
    return this.customers.resume(id);
  }

  @Get('analytics')
  @RequirePermission('dashboard.read')
  analyticsView(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analytics.view({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
  }

  @Get('segments')
  @RequirePermission('support.read')
  segmentList() {
    return this.segments.list();
  }

  @Get('segments/count')
  @RequirePermission('support.read')
  segmentCount(@Query('rules') rules?: string) {
    return this.segments.count(rules);
  }

  @Post('segments')
  @RequirePermission('support.write')
  addSegment(@Body() body: unknown) {
    return this.segments.add(body);
  }

  @Patch('segments/:id')
  @RequirePermission('support.write')
  editSegment(@Param('id') id: string, @Body() body: unknown) {
    return this.segments.edit(id, body);
  }

  @Delete('segments/:id')
  @RequirePermission('support.write')
  removeSegment(@Param('id') id: string) {
    return this.segments.remove(id);
  }
}
