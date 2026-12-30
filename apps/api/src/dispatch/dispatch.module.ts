import { Module } from '@nestjs/common';
import { ReferralsModule } from '../referrals/referrals.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { NotifyModule } from '../notify/notify.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { DispatchController } from './dispatch.controller.js';
import { DispatchService } from './dispatch.service.js';

@Module({
  imports: [DatabaseModule, AuthModule, ProvidersModule, WalletModule, RewardsModule, ReferralsModule, NotifyModule, WhatsAppModule],
  controllers: [DispatchController],
  providers: [DispatchService],
  exports: [DispatchService],
})
export class DispatchModule {}
