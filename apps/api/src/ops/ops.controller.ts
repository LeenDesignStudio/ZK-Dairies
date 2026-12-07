import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { OpsService } from './ops.service.js';

type StaffRequest = { user?: AuthUser };

@Controller('ops')
export class OpsController {
  constructor(@Inject(OpsService) private readonly ops: OpsService) {}

  @Get('wallets')
  @RequirePermission('billing.read')
  wallets(@Query('q') q?: string) {
    return this.ops.searchWallets(q ?? '');
  }

  @Get('wallets/:id')
  @RequirePermission('billing.read')
  wallet(@Param('id') id: string) {
    return this.ops.wallet(id);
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

  @Post('settlements')
  @RequirePermission('billing.write')
  settle(@Body() body: unknown) {
    return this.ops.settle(body);
  }

  @Get('products')
  @RequirePermission('inventory.read')
  products() {
    return this.ops.products();
  }

  @Post('products')
  @RequirePermission('inventory.write')
  saveProduct(@Body() body: unknown) {
    return this.ops.saveProduct(body);
  }

  @Patch('products/:id')
  @RequirePermission('inventory.write')
  setProduct(@Param('id') id: string, @Body() body: unknown) {
    return this.ops.setProduct(id, body);
  }

  @Post('products/:id/stock')
  @RequirePermission('inventory.write')
  stock(@Param('id') id: string, @Body() body: unknown) {
    return this.ops.receiveStock(id, body);
  }

  @Get('zones')
  @RequirePermission('deliveries.read')
  zones() {
    return this.ops.zones();
  }

  @Post('zones')
  @RequirePermission('deliveries.write')
  saveZone(@Body() body: unknown) {
    return this.ops.saveZone(body);
  }

  @Patch('zones/:id')
  @RequirePermission('deliveries.write')
  setZone(@Param('id') id: string, @Body() body: unknown) {
    return this.ops.setZone(id, body);
  }

  @Get('live')
  @RequirePermission('deliveries.read')
  live() {
    return this.ops.live();
  }

  @Get('riders')
  @RequirePermission('deliveries.read')
  riders() {
    return this.ops.riders();
  }

  @Post('riders')
  @RequirePermission('deliveries.write')
  saveRider(@Body() body: unknown) {
    return this.ops.saveRider(body);
  }

  @Get('riders/:id')
  @RequirePermission('deliveries.read')
  rider(@Param('id') id: string) {
    return this.ops.rider(id);
  }

  @Get('reports')
  @RequirePermission('deliveries.read')
  reports() {
    return this.ops.reports();
  }

  @Get('segments')
  @RequirePermission('support.read')
  segments() {
    return this.ops.segments();
  }

  @Post('segments')
  @RequirePermission('support.write')
  saveSegment(@Body() body: unknown) {
    return this.ops.saveSegment(body);
  }
}

function actor(request: StaffRequest): string {
  if (!request.user) {
    throw new UnauthorizedException('Sign in required');
  }
  return request.user.id;
}
