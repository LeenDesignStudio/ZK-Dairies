import { Body, Controller, Delete, Get, Header, Headers, Inject, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { AccountService } from './account.service.js';
import { MeService } from './me.service.js';
import { MoneyService } from './money.service.js';
import { PlansService } from './plans.service.js';

@Controller()
export class CatalogController {
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(MoneyService) private readonly money: MoneyService,
  ) {}

  @Public()
  @Get('catalog/contact')
  contact() {
    return this.money.contact();
  }

  @Public()
  @Get('files/:token')
  async file(@Param('token') token: string): Promise<StreamableFile> {
    const file = await this.money.openLink(token);
    return new StreamableFile(file.body, { type: 'application/pdf', disposition: `inline; filename="${file.name}"` });
  }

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
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(AccountService) private readonly account: AccountService,
  ) {}

  /** An address outside the zones, from a new number that passed the SMS code. */
  @Public()
  @Post('lead')
  lead(@Body() body: unknown) {
    return this.account.lead(undefined, body);
  }

  @Public()
  @Post('onboard')
  onboard(@Body() body: unknown) {
    return this.me.onboard(body);
  }
}

@Controller('me')
export class MeController {
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(PlansService) private readonly plans: PlansService,
    @Inject(MoneyService) private readonly money: MoneyService,
    @Inject(AccountService) private readonly account: AccountService,
  ) {}

  @Public()
  @Get()
  home(@Headers('authorization') header: string | undefined) {
    return this.me.home(header);
  }

  @Public()
  @Get('profile')
  profile(@Headers('authorization') header: string | undefined) {
    return this.account.profile(header);
  }

  @Public()
  @Patch()
  update(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.update(header, body);
  }

  @Public()
  @Post('photo')
  photo(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.photo(header, body);
  }

  @Public()
  @Post('pin')
  pin(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.setPin(header, body);
  }

  @Public()
  @Get('notify')
  topics(@Headers('authorization') header: string | undefined) {
    return this.account.topics(header);
  }

  @Public()
  @Patch('notify')
  setTopic(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.setTopic(header, body);
  }

  @Public()
  @Post('devices')
  registerDevice(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.registerDevice(header, body);
  }

  @Public()
  @Post('devices/forget')
  forgetDevice(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.forgetDevice(header, body);
  }

  @Public()
  @Get('notifications')
  notifications(@Headers('authorization') header: string | undefined) {
    return this.account.notifications(header);
  }

  @Public()
  @Post('notifications/read')
  markRead(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.markRead(header, body);
  }

  @Public()
  @Post('lead')
  lead(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.lead(header, body);
  }

  @Public()
  @Get('addresses')
  addresses(@Headers('authorization') header: string | undefined) {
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
  @Delete('addresses/:id')
  removeAddress(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.removeAddress(header, id);
  }

  @Public()
  @Get('subscriptions')
  subscriptions(@Headers('authorization') header: string | undefined) {
    return this.plans.list(header);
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
  pause(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.plans.pause(header, id, body);
  }

  @Public()
  @Post('subscriptions/:id/resume')
  resume(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.plans.resume(header, id);
  }

  @Public()
  @Post('subscriptions/:id/skip')
  skip(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.plans.skip(header, id, body);
  }

  @Public()
  @Post('subscriptions/:id/cancel')
  cancel(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.plans.cancel(header, id, body);
  }

  @Public()
  @Post('vacation')
  vacation(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.plans.vacation(header, body);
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
  orders(@Headers('authorization') header: string | undefined) {
    return this.plans.orders(header);
  }

  @Public()
  @Post('orders')
  placeOrder(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.placeOrder(header, body);
  }

  @Public()
  @Post('orders/:id/cancel')
  cancelOrder(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.plans.cancelOrder(header, id);
  }

  @Public()
  @Get('wallet')
  wallet(@Headers('authorization') header: string | undefined) {
    return this.money.wallet(header);
  }

  @Public()
  @Patch('wallet')
  autoTopUp(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.money.setAutoTopUp(header, body);
  }

  @Public()
  @Get('wallet/transactions')
  transactions(@Headers('authorization') header: string | undefined, @Query('kind') kind?: string, @Query('before') before?: string) {
    return this.money.transactions(header, kind, before);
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
  @Get('wallet/topups/:id')
  topUpStatus(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.money.topUp(header, id);
  }

  @Public()
  @Get('wallet/statement')
  @Header('content-type', 'text/csv; charset=utf-8')
  statement(@Headers('authorization') header: string | undefined) {
    return this.me.statement(header);
  }

  @Public()
  @Get('statements')
  statements(@Headers('authorization') header: string | undefined) {
    return this.money.statements(header);
  }

  @Public()
  @Get('invoices')
  invoices(@Headers('authorization') header: string | undefined) {
    return this.me.invoices(header);
  }

  @Public()
  @Post('links')
  link(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.money.link(header, body);
  }

  @Public()
  @Get('referral')
  referral(@Headers('authorization') header: string | undefined) {
    return this.money.referral(header);
  }

  @Public()
  @Post('promo')
  promo(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.money.checkPromo(header, body);
  }

  @Public()
  @Get('support')
  tickets(@Headers('authorization') header: string | undefined) {
    return this.account.tickets(header);
  }

  @Public()
  @Post('support')
  openTicket(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.account.openTicket(header, body);
  }

  @Public()
  @Get('support/:id')
  ticket(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.account.ticket(header, id);
  }

  @Public()
  @Post('support/:id')
  replyTicket(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.account.replyTicket(header, id, body);
  }

  @Public()
  @Get('family')
  family(@Headers('authorization') header: string | undefined) {
    return this.me.family(header);
  }

  @Public()
  @Post('family')
  addFamily(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.me.addFamily(header, body);
  }

  @Public()
  @Patch('family/:id')
  patchFamily(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.me.patchFamily(header, id, body);
  }

  @Public()
  @Delete('family/:id')
  removeFamily(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.me.removeFamily(header, id);
  }
}
