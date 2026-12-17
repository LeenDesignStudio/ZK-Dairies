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

@Module({
  imports: [DatabaseModule, ProvidersModule, RiderAuthModule, DispatchModule, BillingModule, WalletModule, WhatsAppModule],
  controllers: [RunController],
  providers: [RunService, RunDayService],
})
export class RunModule {}
