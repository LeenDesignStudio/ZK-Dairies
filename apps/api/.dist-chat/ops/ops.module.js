var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { NotifyModule } from '../notify/notify.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { AnalyticsService } from './analytics.service.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { CustomerDeskService } from './customer.service.js';
import { FleetController } from './fleet.controller.js';
import { FleetService } from './fleet.service.js';
import { MoneyService } from './money.service.js';
import { OpsController } from './ops.controller.js';
import { OpsService } from './ops.service.js';
import { SegmentService } from './segment.service.js';
let OpsModule = class OpsModule {
};
OpsModule = __decorate([
    Module({
        imports: [DatabaseModule, WalletModule, InventoryModule, ProvidersModule, NotifyModule, ScheduleModule],
        controllers: [OpsController, FleetController, CatalogController],
        providers: [OpsService, MoneyService, FleetService, CatalogService, CustomerDeskService, AnalyticsService, SegmentService],
    })
], OpsModule);
export { OpsModule };
//# sourceMappingURL=ops.module.js.map