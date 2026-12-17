import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { isStaffRole, type StaffRole } from '@zk/shared';
import { z } from 'zod';
import type { WriteRequest } from '../auth/audit.interceptor.js';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { UsersService, type PublicUser } from './users.service.js';

const roleSchema = z.string().refine((value): value is StaffRole => isStaffRole(value), 'Unknown role');

const createSchema = z.object({
  email: z.string().trim().min(3),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(200),
  role: roleSchema,
});

const inviteSchema = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().trim().min(1).max(120),
  role: roleSchema,
});

const labelSchema = z.string().trim().max(80);

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  active: z.boolean().optional(),
  role: roleSchema.optional(),
  team: labelSchema.nullable().optional(),
  branch: labelSchema.nullable().optional(),
});

@Controller('users')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  @RequirePermission('users.read')
  list(): Promise<PublicUser[]> {
    return this.users.list();
  }

  @Post()
  @RequirePermission('users.write')
  create(@Body() body: unknown): Promise<PublicUser> {
    return this.users.create(parseBody(createSchema, body));
  }

  @Post('invite')
  @RequirePermission('users.write')
  invite(@Body() body: unknown): Promise<PublicUser> {
    return this.users.invite(parseBody(inviteSchema, body));
  }

  @Post(':id/invite')
  @RequirePermission('users.write')
  inviteAgain(@Param('id') id: string): Promise<PublicUser> {
    return this.users.inviteAgain(id);
  }

  @Patch(':id')
  @RequirePermission('users.write')
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: WriteRequest,
  ): Promise<PublicUser> {
    request.auditBefore = await this.users.get(id);
    return this.users.update(id, parseBody(updateSchema, body));
  }
}
