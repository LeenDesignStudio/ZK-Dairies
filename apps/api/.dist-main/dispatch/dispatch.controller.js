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
import { BadRequestException, Body, Controller, Get, Header, Inject, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { DispatchService, parseDate } from './dispatch.service.js';
const slotSchema = z.enum(['MORNING', 'EVENING']);
const runSchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    slot: slotSchema,
});
const markSchema = z.object({
    status: z.enum(['DELIVERED', 'FAILED']),
    reason: z.string().trim().max(200).nullable().optional(),
    qty: z.number().int().positive().optional(),
});
let DispatchController = class DispatchController {
    dispatch;
    constructor(dispatch) {
        this.dispatch = dispatch;
    }
    board(date, slot) {
        const parsed = slotSchema.safeParse(slot ?? 'MORNING');
        if (!parsed.success) {
            throw new BadRequestException('slot: invalid');
        }
        return this.dispatch.board(parseDate(date), parsed.data);
    }
    auto(body) {
        const input = parseBody(runSchema, body);
        return this.dispatch.auto(input.date, input.slot);
    }
    routes(body) {
        const input = parseBody(runSchema, body);
        return this.dispatch.build(input.date, input.slot);
    }
    mark(id, body) {
        const input = parseBody(markSchema, body);
        return this.dispatch.markStop(id, input.status, input.reason ?? null, input.qty ?? null);
    }
    async pdf(id) {
        const bytes = await this.dispatch.pdf(id);
        return new StreamableFile(bytes, {
            type: 'application/pdf',
            disposition: `inline; filename="manifest-${id}.pdf"`,
        });
    }
};
__decorate([
    Get(),
    RequirePermission('deliveries.read'),
    __param(0, Query('date')),
    __param(1, Query('slot')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], DispatchController.prototype, "board", null);
__decorate([
    Post('auto'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DispatchController.prototype, "auto", null);
__decorate([
    Post('routes'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DispatchController.prototype, "routes", null);
__decorate([
    Post('stops/:id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], DispatchController.prototype, "mark", null);
__decorate([
    Get('manifests/:id/pdf'),
    RequirePermission('deliveries.read'),
    Header('Content-Type', 'application/pdf'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], DispatchController.prototype, "pdf", null);
DispatchController = __decorate([
    Controller('dispatch'),
    __param(0, Inject(DispatchService)),
    __metadata("design:paramtypes", [DispatchService])
], DispatchController);
export { DispatchController };
//# sourceMappingURL=dispatch.controller.js.map