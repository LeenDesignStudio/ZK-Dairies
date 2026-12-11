import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { OpsController } from './ops.controller.js';
import { OpsService } from './ops.service.js';

@Module({
  imports: [DatabaseModule, WalletModule, InventoryModule, ProvidersModule],
  controllers: [OpsController],
  providers: [OpsService],
})
export class OpsModule {}
