import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { SignupReferralController } from './signup-referral.controller.js';
import { SignupReferralService } from './signup-referral.service.js';

@Module({
  imports: [DatabaseModule, CustomerAuthModule, WalletModule],
  controllers: [SignupReferralController],
  providers: [SignupReferralService],
  exports: [SignupReferralService],
})
export class ReferralsModule {}
