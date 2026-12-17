var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { CustomerAuthModule } from '../customer-auth/customer-auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { RewardsController } from './rewards.controller.js';
import { RewardsService } from './rewards.service.js';
let RewardsModule = class RewardsModule {
};
RewardsModule = __decorate([
    Module({
        imports: [DatabaseModule, CustomerAuthModule, WalletModule],
        controllers: [RewardsController],
        providers: [RewardsService],
        exports: [RewardsService],
    })
], RewardsModule);
export { RewardsModule };
//# sourceMappingURL=rewards.module.js.map