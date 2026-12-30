import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { TopUpModule } from '../topups/topup.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { NotifyModule } from '../notify/notify.module.js';
import { CatalogController, MeController, OnboardController } from './me.controller.js';
import { AccountService } from './account.service.js';
import { MeService } from './me.service.js';
import { MoneyService } from './money.service.js';
import { PlansService } from './plans.service.js';
import { ReminderJob } from './reminder.job.js';
import { BillingModule } from '../billing/billing.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { ReferralsModule } from '../referrals/referrals.module.js';

@Module({
  imports: [DatabaseModule, AuthModule, CustomerAuthModule, ProvidersModule, ScheduleModule, TopUpModule, WalletModule, NotifyModule, BillingModule, RewardsModule, ReferralsModule],
  controllers: [CatalogController, OnboardController, MeController],
  providers: [MeService, PlansService, MoneyService, AccountService, ReminderJob],
})
export class MeModule {}
