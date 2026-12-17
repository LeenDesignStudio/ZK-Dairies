var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { DatabaseModule } from '../database.module.js';
import { DispatchModule } from '../dispatch/dispatch.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { RiderAuthModule } from '../rider-auth/rider-auth.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { RunController } from './run.controller.js';
import { RunDayService } from './day.service.js';
import { RunService } from './run.service.js';
let RunModule = class RunModule {
};
RunModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule, RiderAuthModule, DispatchModule, BillingModule, WalletModule, WhatsAppModule],
        controllers: [RunController],
        providers: [RunService, RunDayService],
    })
], RunModule);
export { RunModule };
//# sourceMappingURL=run.module.js.map