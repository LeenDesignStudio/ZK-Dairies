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
import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { MAPS, STORAGE } from '../providers/tokens.js';
import { loadEnv } from '../env.js';
import { handleNewMessages } from './journey.js';
import { parseWebhook } from './parse-webhook.js';
import { WhatsAppOutbound } from './outbound.js';
import { attachInboundProof } from './proof.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';
let RegistrationService = class RegistrationService {
    store;
    self;
    maps;
    outbound;
    prisma;
    storage;
    constructor(store, self, maps, outbound, prisma, storage) {
        this.store = store;
        this.self = self;
        this.maps = maps;
        this.outbound = outbound;
        this.prisma = prisma;
        this.storage = storage;
    }
    async onInbound(payload, createdIds, now = new Date()) {
        const fresh = parseWebhook(payload).messages.filter((message) => createdIds.includes(message.id));
        await handleNewMessages(fresh, {
            store: this.store,
            self: this.self,
            maps: this.maps,
            now,
            flowId: loadEnv().WHATSAPP_REGISTER_FLOW_ID,
            send: (input) => this.outbound.send(input, now),
            proof: (message) => attachInboundProof(message, this.storage, {
                find: (providerMessageId) => this.prisma.message.findUnique({ where: { providerMessageId }, select: { id: true, mediaKey: true } }),
                save: (id, mediaKey) => this.prisma.message.update({ where: { id }, data: { mediaKey } }).then(() => undefined),
            }),
        });
    }
};
RegistrationService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaRegistrationStore)),
    __param(1, Inject(PrismaSelfStore)),
    __param(2, Inject(MAPS)),
    __param(3, Inject(WhatsAppOutbound)),
    __param(4, Inject(PrismaClient)),
    __param(5, Inject(STORAGE)),
    __metadata("design:paramtypes", [PrismaRegistrationStore,
        PrismaSelfStore, Object, WhatsAppOutbound,
        PrismaClient, Object])
], RegistrationService);
export { RegistrationService };
//# sourceMappingURL=registration.service.js.map