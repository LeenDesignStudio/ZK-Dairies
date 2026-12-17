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
import { BusinessController } from './business.controller.js';
import { BusinessService } from './business.service.js';
let BusinessModule = class BusinessModule {
};
BusinessModule = __decorate([
    Module({
        imports: [DatabaseModule, BillingModule, ScheduleModule],
        controllers: [BusinessController],
        providers: [BusinessService],
    })
], BusinessModule);
export { BusinessModule };
//# sourceMappingURL=business.module.js.map