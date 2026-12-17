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

@Module({
  imports: [DatabaseModule, ProvidersModule, WhatsAppModule, NotifyModule],
  controllers: [BillingController],
  providers: [BillingService, BillingJob, PaymentsService, PaymentsJob, InvoicesService],
  exports: [PaymentsService, BillingService, BillingJob, PaymentsJob],
})
export class BillingModule {}
