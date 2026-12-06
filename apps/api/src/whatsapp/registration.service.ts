import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { MAPS, STORAGE } from '../providers/tokens.js';
import type { MapsProvider, StorageProvider } from '../providers/types.js';
import { loadEnv } from '../env.js';
import { handleNewMessages } from './journey.js';
import { parseWebhook } from './parse-webhook.js';
import { WhatsAppOutbound } from './outbound.js';
import { attachInboundProof } from './proof.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';

@Injectable()
export class RegistrationService {
  constructor(
    @Inject(PrismaRegistrationStore) private readonly store: PrismaRegistrationStore,
    @Inject(PrismaSelfStore) private readonly self: PrismaSelfStore,
    @Inject(MAPS) private readonly maps: MapsProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(STORAGE) private readonly storage: StorageProvider,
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
    for (const message of fresh) {
      await attachInboundProof(message, this.storage, {
        find: (providerMessageId) => this.prisma.message.findUnique({ where: { providerMessageId }, select: { id: true, mediaKey: true } }),
        save: (id, mediaKey) => this.prisma.message.update({ where: { id }, data: { mediaKey } }).then(() => undefined),
      });
    }
  }
}
