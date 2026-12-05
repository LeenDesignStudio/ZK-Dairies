import { Inject, Injectable } from '@nestjs/common';
import { MAPS } from '../providers/tokens.js';
import type { MapsProvider } from '../providers/types.js';
import { loadEnv } from '../env.js';
import { handleNewMessages } from './journey.js';
import { parseWebhook } from './parse-webhook.js';
import { WhatsAppOutbound } from './outbound.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';

@Injectable()
export class RegistrationService {
  constructor(
    @Inject(PrismaRegistrationStore) private readonly store: PrismaRegistrationStore,
    @Inject(PrismaSelfStore) private readonly self: PrismaSelfStore,
    @Inject(MAPS) private readonly maps: MapsProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async onInbound(payload: unknown, createdIds: readonly string[], now = new Date()): Promise<void> {
    const fresh = parseWebhook(payload).messages.filter((message) => createdIds.includes(message.id));
    await handleNewMessages(fresh, {
      store: this.store,
      self: this.self,
      maps: this.maps,
      now,
      flowId: loadEnv().WHATSAPP_REGISTER_FLOW_ID,
      send: (input) => this.outbound.send(input, now),
    });
  }
}
