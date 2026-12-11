import { BadRequestException, Body, Controller, Get, Inject, Param, Patch, Post, Query, Req, StreamableFile, UnauthorizedException } from '@nestjs/common';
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

  @Get('map')
  @RequirePermission('deliveries.read')
  map() {
    return this.ops.mapInfo();
  }

  @Get('map-tiles/:z/:x/:y')
  @RequirePermission('deliveries.read')
  async mapTile(@Param('z') z: string, @Param('x') x: string, @Param('y') y: string): Promise<StreamableFile> {
    const tile = await this.ops.mapTile(Number(z), Number(x), Number(y));
    return new StreamableFile(Buffer.from(tile.body), { type: tile.contentType });
  }

  @Post('riders/:id/rate')
  @RequirePermission('deliveries.write')
  rate(@Param('id') id: string, @Body() body: unknown) {
    const input = parseRate(body);
    return this.ops.setRate(id, input.ratePaisa);
  }

  @Post('payouts')
  @RequirePermission('deliveries.write')
  payout(@Body() body: unknown) {
    const input = parsePayout(body);
    return this.ops.openPayout(input.riderId, input.from, input.to);
  }

  @Post('payouts/:id/paid')
  @RequirePermission('billing.write')
  pay(@Param('id') id: string, @Req() request: StaffRequest) {
    return this.ops.markPaid(id, actor(request));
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

function parseRate(body: unknown): { ratePaisa: number } {
  if (typeof body !== 'object' || body === null || !('ratePaisa' in body) || typeof body.ratePaisa !== 'number' || !Number.isInteger(body.ratePaisa) || body.ratePaisa < 0 || body.ratePaisa > 100_000_000) {
    throw new BadRequestException('Enter a rate in paisa');
  }
  return { ratePaisa: body.ratePaisa };
}

function parsePayout(body: unknown): { riderId: string; from: string; to: string } {
  if (typeof body !== 'object' || body === null) {
    throw new BadRequestException('Enter the period');
  }
  const row = body as { riderId?: unknown; from?: unknown; to?: unknown };
  if (typeof row.riderId !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(String(row.from)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(row.to))) {
    throw new BadRequestException('Enter the period');
  }
  return { riderId: row.riderId, from: String(row.from), to: String(row.to) };
}

function actor(request: StaffRequest): string {
  if (!request.user) {
    throw new UnauthorizedException('Sign in required');
  }
  return request.user.id;
}
