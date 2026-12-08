import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { HandoverController } from './handover.controller.js';
import { HandoverService } from './handover.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [HandoverController],
  providers: [HandoverService],
})
export class HandoverModule {}
