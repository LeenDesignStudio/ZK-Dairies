import { Body, Controller, Delete, Get, Header, Headers, Inject, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { MeService } from './me.service.js';

@Controller()
export class CatalogController {
  constructor(@Inject(MeService) private readonly me: MeService) {}

  @Public()
  @Get('catalog/products')
  products() {
    return this.me.products();
  }

  @Public()
  @Post('catalog/check')
  check(@Body() body: unknown) {
    return this.me.check(body);
  }
}

@Controller('auth')
export class OnboardController {
  constructor(@Inject(MeService) private readonly me: MeService) {}

  @Public()
  @Post('onboard')
  onboard(@Body() body: unknown) {
    return this.me.onboard(body);
  }
}

@Controller('me')
export class MeController {
  constructor(@Inject(MeService) private readonly me: MeService) {}

  @Public()
  @Get()
  home(@Headers('authorization') header?: string) {
    return this.me.home(header);
  }

  @Public()
  @Patch()
  language(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.setLanguage(header, body);
  }

  @Public()
  @Post('pin')
  pin(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.setPin(header, body);
  }

  @Public()
  @Patch('notify')
  notify(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.setNotify(header, body);
  }

  @Public()
  @Get('addresses')
  addresses(@Headers('authorization') header?: string) {
    return this.me.addresses(header);
  }

  @Public()
  @Post('addresses')
  addAddress(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.addAddress(header, body);
  }

  @Public()
  @Patch('addresses/:id')
  patchAddress(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.patchAddress(header, id, body);
  }

  @Public()
  @Get('subscriptions')
  subscriptions(@Headers('authorization') header?: string) {
    return this.me.subscriptions(header);
  }

  @Public()
  @Post('subscriptions')
  addSubscription(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.addSubscription(header, body);
  }

  @Public()
  @Patch('subscriptions/:id')
  patchSubscription(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.patchSubscription(header, id, body);
  }

  @Public()
  @Post('subscriptions/:id/pause')
  pause(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.pause(header, id);
  }

  @Public()
  @Post('subscriptions/:id/resume')
  resume(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.resume(header, id);
  }

  @Public()
  @Post('subscriptions/:id/skip')
  skip(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.skip(header, id, body);
  }

  @Public()
  @Post('subscriptions/:id/vacation')
  vacation(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.vacation(header, id, body);
  }

  @Public()
  @Get('deliveries')
  deliveries(@Headers('authorization') header: string | undefined, @Query('from') from?: string, @Query('to') to?: string) {
    return this.me.deliveries(header, from, to);
  }

  @Public()
  @Get('map-tiles/:z/:x/:y')
  async mapTile(
    @Headers('authorization') header: string | undefined,
    @Param('z') z: string,
    @Param('x') x: string,
    @Param('y') y: string,
  ): Promise<StreamableFile> {
    const tile = await this.me.mapTile(header, Number(z), Number(x), Number(y));
    return new StreamableFile(Buffer.from(tile.body), { type: tile.contentType });
  }

  @Public()
  @Get('deliveries/:id')
  delivery(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.delivery(header, id);
  }

  @Public()
  @Post('deliveries/:id/call')
  callRider(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.callRider(header, id);
  }

  @Public()
  @Post('deliveries/:id/rating')
  rate(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.rate(header, id, body);
  }

  @Public()
  @Get('orders')
  orders(@Headers('authorization') header?: string) {
    return this.me.orders(header);
  }

  @Public()
  @Post('orders')
  placeOrder(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.placeOrder(header, body);
  }

  @Public()
  @Patch('wallet')
  autoTopUp(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.setAutoTopUp(header, body);
  }

  @Public()
  @Post('wallet/topups')
  topUp(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.startTopUp(header, body);
  }

  @Public()
  @Post('wallet/topups/bank')
  bank(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.startBank(header, body);
  }

  @Public()
  @Get('wallet/statement')
  @Header('content-type', 'text/csv; charset=utf-8')
  statement(@Headers('authorization') header?: string) {
    return this.me.statement(header);
  }

  @Public()
  @Get('invoices')
  invoices(@Headers('authorization') header?: string) {
    return this.me.invoices(header);
  }

  @Public()
  @Get('support')
  support(@Headers('authorization') header?: string) {
    return this.me.support(header);
  }

  @Public()
  @Post('support')
  sendSupport(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.sendSupport(header, body);
  }

  @Public()
  @Get('family')
  family(@Headers('authorization') header?: string) {
    return this.me.family(header);
  }

  @Public()
  @Post('family')
  addFamily(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.addFamily(header, body);
  }

  @Public()
  @Delete('family/:id')
  removeFamily(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.removeFamily(header, id);
  }
}
