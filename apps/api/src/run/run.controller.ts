import { Body, Controller, Get, Headers, Inject, Param, Post, Query } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { RunDayService } from './day.service.js';
import { RunService } from './run.service.js';

@Controller('run')
export class RunController {
  constructor(
    @Inject(RunService) private readonly run: RunService,
    @Inject(RunDayService) private readonly day: RunDayService,
  ) {}

  @Public()
  @Get()
  home(@Headers('authorization') header?: string) {
    return this.day.home(header);
  }

  @Public()
  @Post('shift')
  shift(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.shift(header, body);
  }

  @Public()
  @Get('route')
  route(@Headers('authorization') header?: string) {
    return this.day.route(header);
  }

  @Public()
  @Post('load')
  load(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.confirmLoad(header, body);
  }

  @Public()
  @Get('stops/:id')
  stop(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.day.stop(header, id);
  }

  @Public()
  @Get('stops/:id/map')
  map(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.day.map(header, id);
  }

  @Public()
  @Get('cash')
  cashList(@Headers('authorization') header?: string) {
    return this.day.cash(header);
  }

  @Public()
  @Get('profile')
  profile(@Headers('authorization') header: string | undefined, @Query('device') device?: string) {
    return this.day.profile(header, device);
  }

  @Public()
  @Post('stops/:id/code')
  code(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.run.sendCode(header, id);
  }

  @Public()
  @Post('stops/:id/deliver')
  deliver(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.run.deliver(header, id, body);
  }

  @Public()
  @Post('stops/:id/fail')
  fail(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.run.fail(header, id, body);
  }

  @Public()
  @Post('stops/:id/later')
  later(@Headers('authorization') header: string | undefined, @Param('id') id: string, @Body() body: unknown) {
    return this.run.later(header, id, body);
  }

  @Public()
  @Post('stops/:id/retry')
  retry(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.run.retry(header, id);
  }

  @Public()
  @Post('stops/:id/call')
  call(@Headers('authorization') header: string | undefined, @Param('id') id: string) {
    return this.run.call(header, id);
  }

  @Public()
  @Post('cash')
  cash(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.collect(header, body);
  }

  @Public()
  @Post('topup')
  topUp(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.topUp(header, body);
  }

  @Public()
  @Post('location')
  location(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.point(header, body);
  }

  @Public()
  @Post('handover')
  handover(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.handover(header, body);
  }

  @Public()
  @Post('report')
  report(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.run.report(header, body);
  }
}
