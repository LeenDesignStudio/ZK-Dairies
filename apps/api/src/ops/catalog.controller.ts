import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { actor, type StaffRequest } from './actor.js';
import { CatalogService } from './catalog.service.js';

@Controller('ops')
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get('products')
  @RequirePermission('inventory.read')
  products() {
    return this.catalog.products();
  }

  @Post('products')
  @RequirePermission('inventory.write')
  addProduct(@Body() body: unknown) {
    return this.catalog.addProduct(body);
  }

  @Patch('products/:id')
  @RequirePermission('inventory.write')
  editProduct(@Param('id') id: string, @Body() body: unknown) {
    return this.catalog.editProduct(id, body);
  }

  @Post('products/:id/stock')
  @RequirePermission('inventory.write')
  stock(@Param('id') id: string, @Body() body: unknown) {
    return this.catalog.receiveStock(id, body);
  }

  @Post('products/:id/prices')
  @RequirePermission('inventory.write')
  schedulePrice(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    return this.catalog.schedulePrice(id, body, actor(request));
  }

  @Delete('products/:id/prices/:priceId')
  @RequirePermission('inventory.write')
  cancelPrice(@Param('id') id: string, @Param('priceId') priceId: string) {
    return this.catalog.cancelPrice(id, priceId);
  }

  @Get('zones')
  @RequirePermission('deliveries.read')
  zones() {
    return this.catalog.zones();
  }

  @Get('slots')
  @RequirePermission('deliveries.read')
  slots() {
    return this.catalog.slots();
  }

  @Put('slots')
  @RequirePermission('deliveries.write')
  saveSlots(@Body() body: unknown) {
    return this.catalog.saveSlots(body);
  }

  @Get('zones/inside')
  @RequirePermission('deliveries.read')
  inside(@Query('corners') corners?: string) {
    return this.catalog.inside(corners ?? '');
  }

  @Post('zones')
  @RequirePermission('deliveries.write')
  addZone(@Body() body: unknown) {
    return this.catalog.addZone(body);
  }

  @Patch('zones/:id')
  @RequirePermission('deliveries.write')
  editZone(@Param('id') id: string, @Body() body: unknown) {
    return this.catalog.editZone(id, body);
  }

  @Delete('zones/:id')
  @RequirePermission('deliveries.write')
  deleteZone(@Param('id') id: string) {
    return this.catalog.deleteZone(id);
  }
}
