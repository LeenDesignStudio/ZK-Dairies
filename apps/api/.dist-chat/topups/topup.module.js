var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { PaymentWebhookController, TopUpController } from './topup.controller.js';
import { NotifyModule } from '../notify/notify.module.js';
import { TopUpJob } from './topup.job.js';
import { TopUpService } from './topup.service.js';
let TopUpModule = class TopUpModule {
};
TopUpModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule, WalletModule, CustomerAuthModule, RewardsModule, NotifyModule],
        controllers: [TopUpController, PaymentWebhookController],
        providers: [TopUpService, TopUpJob],
        exports: [TopUpService],
    })
], TopUpModule);
export { TopUpModule };
//# sourceMappingURL=topup.module.js.map