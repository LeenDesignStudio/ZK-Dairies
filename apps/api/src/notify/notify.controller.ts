import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { NotifyService, type CampaignRow, type Reach } from './notify.service.js';

@Controller('notify')
export class NotifyController {
  constructor(@Inject(NotifyService) private readonly notify: NotifyService) {}

  @Get('campaigns')
  @RequirePermission('support.read')
  campaigns(): Promise<CampaignRow[]> {
    return this.notify.campaigns();
  }

  @Get('templates')
  @RequirePermission('support.read')
  templates(): ReturnType<NotifyService['templates']> {
    return this.notify.templates();
  }

  @Get('reach')
  @RequirePermission('support.read')
  reach(@Query('kind') kind?: string, @Query('segmentId') segmentId?: string, @Query('channels') channels?: string): Promise<Reach> {
    return this.notify.reach({
      kind: kind ?? 'MESSAGE',
      ...(segmentId ? { segmentId } : {}),
      ...(channels ? { channels: channels.split(',') } : {}),
    });
  }

  @Post('campaigns')
  @RequirePermission('support.write')
  create(@Body() body: unknown): Promise<{ id: string }> {
    return this.notify.create(body);
  }

  @Patch('campaigns/:id')
  @RequirePermission('support.write')
  update(@Param('id') id: string, @Body() body: unknown): Promise<{ id: string }> {
    return this.notify.update(id, body);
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
