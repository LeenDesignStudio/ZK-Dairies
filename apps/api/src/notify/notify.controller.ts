import { Body, Controller, Get, Inject, Post } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { NotifyService } from './notify.service.js';

@Controller('notify')
export class NotifyController {
  constructor(@Inject(NotifyService) private readonly notify: NotifyService) {}

  @Get('campaigns')
  @RequirePermission('support.read')
  campaigns(): Promise<{ id: string; name: string; kind: string; status: string; sendAt: string | null; segment: string | null; sent: number; failed: number; queued: number }[]> {
    return this.notify.campaigns();
  }

  @Post('campaigns')
  @RequirePermission('support.write')
  create(@Body() body: unknown): Promise<{ id: string }> {
    return this.notify.create(body);
  }

  @Post('run')
  @RequirePermission('support.write')
  run(): Promise<{ sent: number }> {
    return this.notify.run();
  }

  @Post('events')
  @RequirePermission('support.write')
  event(@Body() body: unknown): Promise<{ id: string; status: string }> {
    return this.notify.event(body);
  }
}
