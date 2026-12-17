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

@Module({
  imports: [DatabaseModule, WhatsAppModule, WalletModule, BillingModule, ScheduleModule],
  controllers: [SupportController],
  providers: [SupportService, TicketsService, RemediesService],
})
export class SupportModule {}
