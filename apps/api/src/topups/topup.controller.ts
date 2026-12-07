import { Body, Controller, Headers, Inject, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { Public, RequirePermission } from '../auth/metadata.js';
import type { AuthUser } from '../auth/auth-user.js';
import { TopUpService } from './topup.service.js';

type StaffRequest = { user?: AuthUser };

@Controller()
export class TopUpController {
  constructor(@Inject(TopUpService) private readonly topups: TopUpService) {}

  @Public()
  @Post('wallet/topups')
  start(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.topups.start(header, body);
  }

  @Public()
  @Post('wallet/topups/bank')
  bank(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.topups.startBank(header, body);
  }

  @Post('wallet/topups/:id/verify')
  @RequirePermission('billing.write')
  review(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    if (!request.user) {
      throw new UnauthorizedException('Sign in required');
    }
    return this.topups.review(id, body, request.user.id);
  }
}

@Controller('webhooks/payments')
export class PaymentWebhookController {
  constructor(@Inject(TopUpService) private readonly topups: TopUpService) {}

  @Public()
  @Post(':gateway')
  callback(@Param('gateway') gateway: string, @Body() body: unknown) {
    return this.topups.callback(gateway, body);
  }
}
