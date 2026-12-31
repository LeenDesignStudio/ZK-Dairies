import { Module } from '@nestjs/common';
import { ProvidersModule } from '../providers/providers.module.js';
import { PublicPlacesController, StaffPlacesController } from './places.controller.js';
import { PlacesService } from './places.service.js';

@Module({
  imports: [ProvidersModule],
  controllers: [StaffPlacesController, PublicPlacesController],
  providers: [PlacesService],
})
export class PlacesModule {}
