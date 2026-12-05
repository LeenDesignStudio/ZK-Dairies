import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { WhatsAppModule } from '../whatsapp/whatsapp.module.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

@Module({
  imports: [DatabaseModule, WhatsAppModule],
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
