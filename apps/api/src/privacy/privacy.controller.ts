import { Body, Controller, Get, Inject, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { RequirePermission } from '../auth/metadata.js';
import { PrivacyService, type CustomerExport, type FlaggedPayment, type PrivacyDecision, type PrivacyRequest, type SessionRow } from './privacy.service.js';

@Controller('privacy')
export class PrivacyController {
  constructor(@Inject(PrivacyService) private readonly privacy: PrivacyService) {}

  @Get('requests')
  @RequirePermission('users.read')
  requests(): Promise<PrivacyRequest[]> {
    return this.privacy.requests();
  }

  @Post('requests/:id')
  @RequirePermission('users.write')
  decide(@Param('id') id: string, @Body() body: unknown): Promise<PrivacyDecision> {
    return this.privacy.decide(id, body);
  }

  @Get('requests/:id/export')
  @RequirePermission('users.write')
  download(@Param('id') id: string, @Req() request: { user?: AuthUser }): Promise<CustomerExport> {
    if (!request.user) {
      throw new UnauthorizedException('Sign in required');
    }
    return this.privacy.download(id, request.user.id);
  }

  @Get('flags')
  @RequirePermission('users.read')
  flags(): Promise<FlaggedPayment[]> {
    return this.privacy.flags();
  }

  @Get('sessions')
  @RequirePermission('users.read')
  sessions(): Promise<SessionRow[]> {
    return this.privacy.sessions();
  }

  @Post('sessions/:id/revoke')
  @RequirePermission('users.write')
  revoke(@Param('id') id: string, @Body() body: unknown): Promise<{ id: string }> {
    return this.privacy.revoke(id, body);
  }
}
