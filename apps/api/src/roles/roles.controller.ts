import { Body, Controller, Get, Inject, Param, Put, Req } from '@nestjs/common';
import { isPermission, type Permission } from '@zk/shared';
import { z } from 'zod';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RolesService, type PublicRole } from './roles.service.js';

const updateSchema = z.object({
  permissions: z.array(
    z.string().refine((value): value is Permission => isPermission(value), 'Unknown permission'),
  ),
});

@Controller('roles')
export class RolesController {
  constructor(@Inject(RolesService) private readonly roles: RolesService) {}

  @Get()
  @RequirePermission('roles.read')
  list(): Promise<PublicRole[]> {
    return this.roles.list();
  }

  @Put(':code/permissions')
  @RequirePermission('roles.write')
  async setPermissions(
    @Param('code') code: string,
    @Body() body: unknown,
    @Req() request: WriteRequest,
  ): Promise<PublicRole> {
    request.auditBefore = await this.roles.get(code);
    return this.roles.setPermissions(code, parseBody(updateSchema, body).permissions);
  }
}
