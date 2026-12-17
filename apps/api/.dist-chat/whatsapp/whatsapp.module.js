var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule } from '../database.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { FlowController } from './flow.controller.js';
import { FlowExchangeService } from './flow.service.js';
import { WhatsAppMessagesController } from './messages.controller.js';
import { OUTBOUND_JOBS, WhatsAppOutbound } from './outbound.js';
import { WhatsAppQueue } from './queue.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';
import { RegistrationService } from './registration.service.js';
import { WhatsAppUpdates } from './updates.service.js';
import { PrismaWhatsAppStore } from './store.js';
import { MessageTemplatesController } from './templates.controller.js';
import { WhatsAppWebhookController } from './webhook.controller.js';
let WhatsAppModule = class WhatsAppModule {
};
WhatsAppModule = __decorate([
    Module({
        imports: [DatabaseModule, ProvidersModule, forwardRef(() => WalletModule)],
        controllers: [WhatsAppWebhookController, FlowController, MessageTemplatesController, WhatsAppMessagesController],
        providers: [
            PrismaWhatsAppStore,
            PrismaRegistrationStore,
            PrismaSelfStore,
            RegistrationService,
            FlowExchangeService,
            WhatsAppOutbound,
            WhatsAppQueue,
            WhatsAppUpdates,
            { provide: OUTBOUND_JOBS, useExisting: WhatsAppQueue },
        ],
        exports: [WhatsAppOutbound, WhatsAppUpdates],
    })
], WhatsAppModule);
export { WhatsAppModule };
//# sourceMappingURL=whatsapp.module.js.map