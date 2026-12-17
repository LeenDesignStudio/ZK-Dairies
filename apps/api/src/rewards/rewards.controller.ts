import { Body, Controller, Get, Headers, Inject, Param, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import { Public, RequirePermission } from '../auth/metadata.js';
import { RewardsService } from './rewards.service.js';

type StaffRequest = { user?: AuthUser };

@Controller()
export class RewardsController {
  constructor(@Inject(RewardsService) private readonly rewards: RewardsService) {}

  @Public()
  @Post('wallet/referral')
  issue(@Headers('authorization') header: string | undefined) {
    return this.rewards.issue(header);
  }

  @Public()
  @Post('wallet/referral/claim')
  claim(@Headers('authorization') header: string | undefined, @Body() body: unknown) {
    return this.rewards.claim(header, body);
  }

  @Post('promos')
  @RequirePermission('billing.write')
  createPromo(@Body() body: unknown) {
    return this.rewards.createPromo(body);
  }

  @Get('promos')
  @RequirePermission('billing.read')
  listPromos() {
    return this.rewards.listPromos();
  }

  /** The areas a code can be kept to. Billing staff cannot open the zone settings. */
  @Get('promos/zones')
  @RequirePermission('billing.read')
  promoZones() {
    return this.rewards.promoZones();
  }

  @Get('rewards/summary')
  @RequirePermission('billing.read')
  summary() {
    return this.rewards.summary();
  }

  @Get('rewards/referrals')
  @RequirePermission('billing.read')
  referrals() {
    return this.rewards.referrals();
  }

  @Patch('promos/:id')
  @RequirePermission('billing.write')
  setPromo(@Param('id') id: string, @Body() body: unknown) {
    return this.rewards.setPromoActive(id, body);
  }

  @Post('loyalty/rules')
  @RequirePermission('billing.write')
  createRule(@Body() body: unknown) {
    return this.rewards.createRule(body);
  }

  @Get('loyalty/rules')
  @RequirePermission('billing.read')
  listRules() {
    return this.rewards.listRules();
  }

  @Patch('loyalty/rules/:id')
  @RequirePermission('billing.write')
  setRule(@Param('id') id: string, @Body() body: unknown) {
    return this.rewards.setRuleActive(id, body);
  }

  @Get('rewards/settings')
  @RequirePermission('billing.read')
  settings() {
    return this.rewards.settings();
  }

  @Patch('rewards/settings')
  @RequirePermission('billing.write')
  updateSettings(@Body() body: unknown) {
    return this.rewards.updateSettings(body);
  }

  @Get('rewards/reviews')
  @RequirePermission('billing.read')
  reviews() {
    return this.rewards.listReviews();
  }

  @Post('rewards/reviews/:id')
  @RequirePermission('billing.write')
  decide(@Param('id') id: string, @Body() body: unknown, @Req() request: StaffRequest) {
    if (!request.user) {
      throw new UnauthorizedException('Sign in required');
    }
    return this.rewards.decide(id, body, request.user.id);
  }
}
