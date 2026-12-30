import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Put } from '@nestjs/common';
import { Public, RequirePermission } from '../auth/metadata.js';
import { SignupReferralService } from './signup-referral.service.js';

@Controller()
export class SignupReferralController {
  constructor(@Inject(SignupReferralService) private readonly referrals: SignupReferralService) {}

  /** The customer's own code, what friends save, and how many have joined. */
  @Public()
  @Get('me/signup-referral')
  mine(@Headers('authorization') header: string | undefined) {
    return this.referrals.mine(header);
  }

  /** Checks a friend's code during signup. Needs the token from the SMS step. */
  @Public()
  @Post('auth/referral-check')
  check(@Body() body: unknown) {
    return this.referrals.check(body);
  }

  @Get('signup-referrals')
  @RequirePermission('billing.read')
  list() {
    return this.referrals.list();
  }

  @Get('signup-referrals/settings')
  @RequirePermission('billing.read')
  settings() {
    return this.referrals.settings();
  }

  @Patch('signup-referrals/settings')
  @RequirePermission('billing.write')
  updateSettings(@Body() body: unknown) {
    return this.referrals.updateSettings(body);
  }

  @Get('signup-referrals/rates')
  @RequirePermission('billing.read')
  rates() {
    return this.referrals.rates();
  }

  @Put('signup-referrals/rates/:productId')
  @RequirePermission('billing.write')
  setRate(@Param('productId') productId: string, @Body() body: unknown) {
    return this.referrals.setRate(productId, body);
  }
}
