import { Body, Controller, Get, Inject, Put, Req } from '@nestjs/common';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { BusinessService } from './business.service.js';
import { businessSchema, type BusinessSettings } from './rules.js';

@Controller('settings/business')
export class BusinessController {
  constructor(@Inject(BusinessService) private readonly business: BusinessService) {}

  @Get()
  @RequirePermission('users.read')
  read(): Promise<BusinessSettings> {
    return this.business.read();
  }

  @Put()
  @RequirePermission('users.write')
  async save(@Body() body: unknown, @Req() request: WriteRequest): Promise<BusinessSettings> {
    const input = parseBody(businessSchema, body);
    request.auditBefore = await this.business.read();
    return this.business.save(input);
  }
}
