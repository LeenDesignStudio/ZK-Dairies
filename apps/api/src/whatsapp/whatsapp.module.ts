import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WhatsAppMessagesController } from './messages.controller.js';
import { OUTBOUND_JOBS, WhatsAppOutbound } from './outbound.js';
import { WhatsAppQueue } from './queue.js';
import { PrismaWhatsAppStore } from './store.js';
import { MessageTemplatesController } from './templates.controller.js';
import { WhatsAppWebhookController } from './webhook.controller.js';

@Module({
  imports: [DatabaseModule, ProvidersModule],
  controllers: [WhatsAppWebhookController, MessageTemplatesController, WhatsAppMessagesController],
  providers: [
    PrismaWhatsAppStore,
    WhatsAppOutbound,
    WhatsAppQueue,
    { provide: OUTBOUND_JOBS, useExisting: WhatsAppQueue },
  ],
})
export class WhatsAppModule {}
