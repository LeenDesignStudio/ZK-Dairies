import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { AccountsService } from './accounts.service.js';
import { CustomersController } from './customers.controller.js';
import { ImportService } from './import.service.js';
import { LeadsService } from './leads.service.js';
import { CustomerListService } from './list.service.js';

@Module({
  imports: [DatabaseModule, AuthModule, ScheduleModule],
  controllers: [CustomersController],
  providers: [ImportService, AccountsService, LeadsService, CustomerListService],
})
export class CustomersModule {}
