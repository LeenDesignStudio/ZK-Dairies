import { HttpException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { MAPS } from '../providers/tokens.js';
import type { MapsProvider } from '../providers/types.js';
import { loadEnv } from '../env.js';
import { FlowCryptoError, decryptFlowRequest, encryptFlowResponse } from './flow-crypto.js';
import { answerFlow } from './flow-exchange.js';
import { PrismaRegistrationStore } from './register.store.js';
import { WhatsAppOutbound } from './outbound.js';

@Injectable()
export class FlowExchangeService {
  constructor(
    @Inject(PrismaRegistrationStore) private readonly store: PrismaRegistrationStore,
    @Inject(MAPS) private readonly maps: MapsProvider,
    @Inject(WhatsAppOutbound) private readonly outbound: WhatsAppOutbound,
  ) {}

  async handle(body: unknown, now = new Date()): Promise<string> {
    const key = loadEnv().WHATSAPP_FLOW_PRIVATE_KEY;
    if (!key) {
      throw new ServiceUnavailableException('WhatsApp Flow private key is not configured');
    }
    let decrypted;
    try {
      decrypted = decryptFlowRequest(key.replaceAll('\\n', '\n'), body);
    } catch (error) {
      if (error instanceof FlowCryptoError) {
        throw new HttpException('Decryption failed', 421);
      }
      throw error;
    }
    const response = await answerFlow(decrypted.payload, {
      store: this.store,
      maps: this.maps,
      now,
      send: (input) => this.outbound.send(input, now),
    });
    return encryptFlowResponse(response, decrypted.aesKey, decrypted.iv);
  }
}
