var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { HttpException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { MAPS } from '../providers/tokens.js';
import { loadEnv } from '../env.js';
import { FlowCryptoError, decryptFlowRequest, encryptFlowResponse } from './flow-crypto.js';
import { answerFlow } from './flow-exchange.js';
import { PrismaRegistrationStore } from './register.store.js';
import { WhatsAppOutbound } from './outbound.js';
let FlowExchangeService = class FlowExchangeService {
    store;
    maps;
    outbound;
    constructor(store, maps, outbound) {
        this.store = store;
        this.maps = maps;
        this.outbound = outbound;
    }
    async handle(body, now = new Date()) {
        const key = loadEnv().WHATSAPP_FLOW_PRIVATE_KEY;
        if (!key) {
            throw new ServiceUnavailableException('WhatsApp Flow private key is not configured');
        }
        let decrypted;
        try {
            decrypted = decryptFlowRequest(key.replaceAll('\\n', '\n'), body);
        }
        catch (error) {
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
};
FlowExchangeService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaRegistrationStore)),
    __param(1, Inject(MAPS)),
    __param(2, Inject(WhatsAppOutbound)),
    __metadata("design:paramtypes", [PrismaRegistrationStore, Object, WhatsAppOutbound])
], FlowExchangeService);
export { FlowExchangeService };
//# sourceMappingURL=flow.service.js.map