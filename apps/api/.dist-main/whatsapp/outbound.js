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
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { normalizePhone } from './phone.js';
import { PrismaWhatsAppStore } from './store.js';
import { serviceWindowOpen, templateLanguage } from './window.js';
export const OUTBOUND_JOBS = Symbol('OUTBOUND_JOBS');
const WINDOW_CLOSED = 'Outside the 24-hour window; only an approved template can be sent';
function describe(input) {
    switch (input.kind) {
        case 'text':
        case 'buttons':
        case 'list':
        case 'flow':
            return input.body;
        case 'template':
            // The wording goes into the inbox too, so staff can read what the customer got.
            return [`[template] ${input.name}`, ...input.variables].join('\n');
    }
}
function assertShape(input) {
    if (input.kind === 'buttons' && (input.buttons.length < 1 || input.buttons.length > 3)) {
        throw new BadRequestException('A button message needs 1 to 3 buttons');
    }
    if (input.kind === 'buttons' && input.buttons.some((button) => button.title.length > 20)) {
        throw new BadRequestException('Button titles can be at most 20 characters');
    }
    if (input.kind === 'list' && input.button.length > 20) {
        throw new BadRequestException('The list button can be at most 20 characters');
    }
}
let WhatsAppOutbound = class WhatsAppOutbound {
    store;
    jobs;
    constructor(store, jobs) {
        this.store = store;
        this.jobs = jobs;
    }
    async send(input, now = new Date()) {
        assertShape(input);
        const phone = normalizePhone(input.to);
        const customerId = await this.store.ensureCustomer(phone);
        if (input.kind === 'template') {
            const language = templateLanguage(input.language);
            const template = language ? await this.store.findTemplate(input.name, language) : null;
            if (!template?.approved) {
                throw new BadRequestException('Template is not approved');
            }
        }
        else {
            const lastInbound = await this.store.latestInboundAt(customerId);
            if (!serviceWindowOpen(lastInbound, now)) {
                throw new BadRequestException(WINDOW_CLOSED);
            }
        }
        const messageId = await this.store.createOutbound({ customerId, body: describe(input) });
        await this.jobs.enqueue({ messageId, payload: { ...input, to: phone } });
        return { messageId };
    }
};
WhatsAppOutbound = __decorate([
    Injectable(),
    __param(0, Inject(PrismaWhatsAppStore)),
    __param(1, Inject(OUTBOUND_JOBS)),
    __metadata("design:paramtypes", [Object, Object])
], WhatsAppOutbound);
export { WhatsAppOutbound };
//# sourceMappingURL=outbound.js.map