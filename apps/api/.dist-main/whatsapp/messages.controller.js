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
import { Body, Controller, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { WhatsAppOutbound as OutboundService } from './outbound.js';
const phone = z.string().trim().min(8).max(20);
const bodyText = z.string().trim().min(1).max(4096);
const button = z.object({ id: z.string().trim().min(1).max(256), title: z.string().trim().min(1).max(20) });
const sendSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('text'), to: phone, body: bodyText }),
    z.object({
        kind: z.literal('template'),
        to: phone,
        name: z.string().trim().min(1).max(512),
        language: z.string().trim().min(2).max(10),
        variables: z.array(z.string().max(1024)).max(20),
    }),
    z.object({ kind: z.literal('buttons'), to: phone, body: bodyText, buttons: z.array(button).min(1).max(3) }),
    z.object({
        kind: z.literal('list'),
        to: phone,
        body: bodyText,
        button: z.string().trim().min(1).max(20),
        sections: z
            .array(z.object({
            title: z.string().trim().min(1).max(24),
            rows: z
                .array(z.object({
                id: z.string().trim().min(1).max(200),
                title: z.string().trim().min(1).max(24),
                description: z.string().trim().max(72).optional(),
            }))
                .min(1)
                .max(10),
        }))
            .min(1)
            .max(10),
    }),
    z.object({
        kind: z.literal('flow'),
        to: phone,
        body: bodyText,
        flowId: z.string().trim().min(1).max(64),
        flowToken: z.string().trim().min(1).max(256),
        cta: z.string().trim().min(1).max(30),
    }),
]);
let WhatsAppMessagesController = class WhatsAppMessagesController {
    outbound;
    constructor(outbound) {
        this.outbound = outbound;
    }
    send(body) {
        return this.outbound.send(parseBody(sendSchema, body));
    }
};
__decorate([
    Post(),
    RequirePermission('support.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WhatsAppMessagesController.prototype, "send", null);
WhatsAppMessagesController = __decorate([
    Controller('whatsapp/messages'),
    __param(0, Inject(OutboundService)),
    __metadata("design:paramtypes", [OutboundService])
], WhatsAppMessagesController);
export { WhatsAppMessagesController };
//# sourceMappingURL=messages.controller.js.map