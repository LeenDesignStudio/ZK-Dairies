import { Controller, Get, Inject } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import type { HandoverFile } from './export.js';
import { HandoverService } from './handover.service.js';

@Controller('handover')
export class HandoverController {
  constructor(@Inject(HandoverService) private readonly handover: HandoverService) {}

  @Get('export')
  @RequirePermission('users.write')
  exportBooks(): Promise<HandoverFile> {
    return this.handover.exportBooks();
  }
}
