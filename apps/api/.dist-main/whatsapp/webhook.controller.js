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
import { Controller, ForbiddenException, Get, Inject, Post, Req, UnauthorizedException } from '@nestjs/common';
import { loadEnv } from '../env.js';
import { Public } from '../auth/metadata.js';
import { recordWebhook } from './inbox.js';
import { hubField } from './phone.js';
import { RegistrationService } from './registration.service.js';
import { signatureValid } from './signature.js';
import { PrismaWhatsAppStore } from './store.js';
function header(value) {
    return Array.isArray(value) ? value[0] : value;
}
let WhatsAppWebhookController = class WhatsAppWebhookController {
    store;
    registration;
    constructor(store, registration) {
        this.store = store;
        this.registration = registration;
    }
    verify(request) {
        const token = loadEnv().WHATSAPP_VERIFY_TOKEN;
        const mode = hubField(request.query, 'mode');
        const given = hubField(request.query, 'verify_token');
        const challenge = hubField(request.query, 'challenge');
        if (token && mode === 'subscribe' && given === token && challenge.length > 0) {
            return challenge;
        }
        throw new ForbiddenException('Verification failed');
    }
    async receive(request) {
        const secret = loadEnv().WHATSAPP_APP_SECRET;
        const raw = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}));
        if (!secret || !signatureValid(secret, raw, header(request.headers['x-hub-signature-256']))) {
            throw new UnauthorizedException('Invalid signature');
        }
        const payload = JSON.parse(raw.toString('utf8'));
        const recorded = await recordWebhook(this.store, payload);
        await this.registration.onInbound(payload, recorded.createdIds);
        return { received: true };
    }
};
__decorate([
    Get(),
    Public(),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", String)
], WhatsAppWebhookController.prototype, "verify", null);
__decorate([
    Post(),
    Public(),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WhatsAppWebhookController.prototype, "receive", null);
WhatsAppWebhookController = __decorate([
    Controller('webhooks/whatsapp'),
    __param(0, Inject(PrismaWhatsAppStore)),
    __param(1, Inject(RegistrationService)),
    __metadata("design:paramtypes", [PrismaWhatsAppStore,
        RegistrationService])
], WhatsAppWebhookController);
export { WhatsAppWebhookController };
//# sourceMappingURL=webhook.controller.js.map