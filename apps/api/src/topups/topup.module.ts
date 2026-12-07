import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { PaymentWebhookController, TopUpController } from './topup.controller.js';
import { TopUpJob } from './topup.job.js';
import { TopUpService } from './topup.service.js';

@Module({
  imports: [DatabaseModule, ProvidersModule, WalletModule, CustomerAuthModule, RewardsModule],
  controllers: [TopUpController, PaymentWebhookController],
  providers: [TopUpService, TopUpJob],
  exports: [TopUpService],
})
export class TopUpModule {}
