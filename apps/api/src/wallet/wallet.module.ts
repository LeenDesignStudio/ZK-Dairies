import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { WalletService } from './wallet.service.js';

@Module({
  imports: [DatabaseModule, ProvidersModule, forwardRef(() => WhatsAppModule)],
  providers: [WalletService],
  exports: [WalletService],
})
export class WalletModule {}
