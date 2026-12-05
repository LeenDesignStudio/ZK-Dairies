import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { FlowController } from './flow.controller.js';
import { FlowExchangeService } from './flow.service.js';
import { WhatsAppMessagesController } from './messages.controller.js';
import { OUTBOUND_JOBS, WhatsAppOutbound } from './outbound.js';
import { WhatsAppQueue } from './queue.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';
import { RegistrationService } from './registration.service.js';
import { PrismaWhatsAppStore } from './store.js';
import { MessageTemplatesController } from './templates.controller.js';
import { WhatsAppWebhookController } from './webhook.controller.js';

@Module({
  imports: [DatabaseModule, ProvidersModule],
  controllers: [WhatsAppWebhookController, FlowController, MessageTemplatesController, WhatsAppMessagesController],
  providers: [
    PrismaWhatsAppStore,
    PrismaRegistrationStore,
    PrismaSelfStore,
    RegistrationService,
    FlowExchangeService,
    WhatsAppOutbound,
    WhatsAppQueue,
    { provide: OUTBOUND_JOBS, useExisting: WhatsAppQueue },
  ],
  exports: [WhatsAppOutbound],
})
export class WhatsAppModule {}
