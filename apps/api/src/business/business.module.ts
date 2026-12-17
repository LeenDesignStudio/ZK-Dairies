import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { DatabaseModule } from '../database.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { BusinessController } from './business.controller.js';
import { BusinessService } from './business.service.js';

@Module({
  imports: [DatabaseModule, BillingModule, ScheduleModule],
  controllers: [BusinessController],
  providers: [BusinessService],
})
export class BusinessModule {}
