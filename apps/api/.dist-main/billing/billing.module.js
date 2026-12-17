var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { NotifyModule } from '../notify/notify.module.js';
import { BillingController } from './billing.controller.js';
import { BillingJob } from './billing.job.js';
import { BillingService } from './billing.service.js';
import { InvoicesService } from './invoices.service.js';
import { PaymentsJob } from './payments.job.js';
import { PaymentsService } from './payments.service.js';
let BillingModule = class BillingModule {
};
BillingModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule, WhatsAppModule, NotifyModule],
        controllers: [BillingController],
        providers: [BillingService, BillingJob, PaymentsService, PaymentsJob, InvoicesService],
        exports: [PaymentsService, BillingService, BillingJob, PaymentsJob],
    })
], BillingModule);
export { BillingModule };
//# sourceMappingURL=billing.module.js.map