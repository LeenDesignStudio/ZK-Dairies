import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req, StreamableFile } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor, type StaffRequest } from './actor.js';
import { FleetService } from './fleet.service.js';
import { OpsService } from './ops.service.js';

@Controller('ops')
export class FleetController {
  constructor(
    @Inject(FleetService) private readonly fleet: FleetService,
    @Inject(OpsService) private readonly ops: OpsService,
  ) {}

  @Get('map-tiles/:z/:x/:y')
  @RequirePermission('deliveries.read')
  async mapTile(@Param('z') z: string, @Param('x') x: string, @Param('y') y: string): Promise<StreamableFile> {
    const tile = await this.ops.mapTile(Number(z), Number(x), Number(y));
    return new StreamableFile(Buffer.from(tile.body), { type: tile.contentType });
  }

  @Get('live')
  @RequirePermission('deliveries.read')
  live() {
    return this.fleet.live();
  }

  @Get('map')
  @RequirePermission('deliveries.read')
  map() {
    return this.ops.mapInfo();
  }

  @Get('riders')
  @RequirePermission('deliveries.read')
  riders() {
    return this.fleet.riders();
  }

  @Post('riders')
  @RequirePermission('deliveries.write')
  addRider(@Body() body: unknown) {
    return this.fleet.addRider(body);
  }

  @Get('riders/:id')
  @RequirePermission('deliveries.read')
  rider(@Param('id') id: string) {
    return this.ops.rider(id);
  }

  @Patch('riders/:id')
  @RequirePermission('deliveries.write')
  editRider(@Param('id') id: string, @Body() body: unknown) {
    return this.fleet.editRider(id, body);
  }

  @Post('riders/:id/delay')
  @RequirePermission('deliveries.write')
  tellDelay(@Param('id') id: string) {
    return this.fleet.tellDelay(id);
  }

  @Get('devices')
  @RequirePermission('deliveries.read')
  devices() {
    return this.fleet.devices();
  }

  @Post('devices/:id')
  @RequirePermission('deliveries.write')
  decideDevice(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    return this.fleet.decideDevice(id, body, actor(request));
  }

  @Get('payouts')
  @RequirePermission('billing.read')
  payouts(@Query('from') from?: string, @Query('to') to?: string) {
    return this.fleet.payouts({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
  }

  @Post('payouts/extras')
  @RequirePermission('billing.write')
  payoutExtras(@Body() body: unknown) {
    return this.fleet.setExtras(body);
  }

  @Post('payouts/paid')
  @RequirePermission('billing.write')
  pay(@Body() body: unknown, @Req() request: StaffRequest) {
    return this.fleet.pay(body, actor(request));
  }

  @Get('reports')
  @RequirePermission('deliveries.read')
  reports() {
    return this.ops.reports();
  }
}
