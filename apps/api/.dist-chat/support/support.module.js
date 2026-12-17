var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { DatabaseModule } from '../database.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { RemediesService } from './remedies.service.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';
import { TicketsService } from './tickets.service.js';
let SupportModule = class SupportModule {
};
SupportModule = __decorate([
    Module({
        imports: [DatabaseModule, WhatsAppModule, WalletModule, BillingModule, ScheduleModule],
        controllers: [SupportController],
        providers: [SupportService, TicketsService, RemediesService],
    })
], SupportModule);
export { SupportModule };
//# sourceMappingURL=support.module.js.map