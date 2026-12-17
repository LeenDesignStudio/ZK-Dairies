var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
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
let MeModule = class MeModule {
};
MeModule = __decorate([
    Module({
        imports: [DatabaseModule, AuthModule, CustomerAuthModule, ProvidersModule, ScheduleModule, TopUpModule, WalletModule, NotifyModule, BillingModule, RewardsModule],
        controllers: [CatalogController, OnboardController, MeController],
        providers: [MeService, PlansService, MoneyService, AccountService, ReminderJob],
    })
], MeModule);
export { MeModule };
//# sourceMappingURL=me.module.js.map