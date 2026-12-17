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

@Module({
  imports: [DatabaseModule, WalletModule, InventoryModule, ProvidersModule, NotifyModule, ScheduleModule],
  controllers: [OpsController, FleetController, CatalogController],
  providers: [OpsService, MoneyService, FleetService, CatalogService, CustomerDeskService, AnalyticsService, SegmentService],
})
export class OpsModule {}
