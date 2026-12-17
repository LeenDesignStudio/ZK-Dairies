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
import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RemediesService } from './remedies.service.js';
import { SupportService } from './support.service.js';
import { CATEGORIES, PRIORITIES, STATUSES } from './tickets.js';
import { TicketsService } from './tickets.service.js';
const category = z.enum(CATEGORIES);
const priority = z.enum(PRIORITIES);
const text = z.string().trim().min(1).max(4000);
const ticketSchema = z.object({
    customerId: z.string().trim().min(1),
    subject: z.string().trim().min(1).max(200),
    category,
    priority,
    body: text,
    assigneeId: z.string().trim().min(1).optional(),
});
const patchSchema = z.object({
    status: z.enum(STATUSES).optional(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
    priority: priority.optional(),
    category: category.optional(),
});
const noteSchema = z.object({ body: text });
const answerSchema = z.object({ body: text, wait: z.boolean().default(true) });
const moveSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const replySchema = z.object({
    body: z.string().trim().min(1).max(4096).optional(),
    templateName: z.string().trim().min(1).max(512).optional(),
    language: z.string().trim().min(2).max(10).optional(),
    variables: z.array(z.string().max(1024)).max(20).optional(),
});
let SupportController = class SupportController {
    support;
    tickets;
    remedies;
    constructor(support, tickets, remedies) {
        this.support = support;
        this.tickets = tickets;
        this.remedies = remedies;
    }
    inbox() {
        return this.support.inbox();
    }
    thread(id) {
        return this.support.thread(id);
    }
    reply(id, body) {
        return this.support.reply(id, parseBody(replySchema, body));
    }
    returnToBot(id) {
        return this.support.returnToBot(id);
    }
    resolve(id) {
        return this.support.resolve(id);
    }
    deliveries(id) {
        return this.remedies.recent(id);
    }
    credit(id) {
        return this.remedies.credit(id);
    }
    reschedule(id, body) {
        return this.remedies.reschedule(id, parseBody(moveSchema, body).date);
    }
    board() {
        return this.tickets.board();
    }
    createTicket(body, request) {
        return this.tickets.create(parseBody(ticketSchema, body), request.user.id);
    }
    async updateTicket(id, body, request) {
        const patch = parseBody(patchSchema, body);
        request.auditBefore = await this.tickets.summary(id);
        return this.tickets.update(id, patch);
    }
    ticket(id) {
        return this.tickets.detail(id);
    }
    addNote(id, body, request) {
        return this.tickets.note(id, parseBody(noteSchema, body).body, request.user.id);
    }
    answer(id, body, request) {
        const input = parseBody(answerSchema, body);
        return this.tickets.reply(id, input.body, input.wait, request.user.id);
    }
};
__decorate([
    Get(),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "inbox", null);
__decorate([
    Get('conversations/:id'),
    RequirePermission('support.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "thread", null);
__decorate([
    Post('conversations/:id/reply'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "reply", null);
__decorate([
    Post('conversations/:id/return'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "returnToBot", null);
__decorate([
    Post('conversations/:id/resolve'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "resolve", null);
__decorate([
    Get('customers/:id/deliveries'),
    RequirePermission('support.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "deliveries", null);
__decorate([
    Post('deliveries/:id/credit'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "credit", null);
__decorate([
    Post('deliveries/:id/reschedule'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "reschedule", null);
__decorate([
    Get('tickets'),
    RequirePermission('support.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "board", null);
__decorate([
    Post('tickets'),
    RequirePermission('support.write'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "createTicket", null);
__decorate([
    Patch('tickets/:id'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "updateTicket", null);
__decorate([
    Get('tickets/:id'),
    RequirePermission('support.read'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "ticket", null);
__decorate([
    Post('tickets/:id/notes'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "addNote", null);
__decorate([
    Post('tickets/:id/replies'),
    RequirePermission('support.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "answer", null);
SupportController = __decorate([
    Controller('support'),
    __param(0, Inject(SupportService)),
    __param(1, Inject(TicketsService)),
    __param(2, Inject(RemediesService)),
    __metadata("design:paramtypes", [SupportService,
        TicketsService,
        RemediesService])
], SupportController);
export { SupportController };
//# sourceMappingURL=support.controller.js.map