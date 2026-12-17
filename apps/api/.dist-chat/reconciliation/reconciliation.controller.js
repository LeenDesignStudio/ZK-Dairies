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
import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { ReconciliationService } from './reconciliation.service.js';
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const closeSchema = z.object({
    date: dateField,
    riderId: z.string().trim().min(1),
    handed: z.number().int().min(0).max(100_000_000),
    reason: z.string().trim().max(200).optional(),
    note: z.string().trim().max(500).optional(),
});
const correctSchema = z.object({
    handed: z.number().int().min(0).max(100_000_000),
    reason: z.string().trim().min(1).max(200),
    note: z.string().trim().max(500).optional(),
});
let ReconciliationController = class ReconciliationController {
    reconciliation;
    constructor(reconciliation) {
        this.reconciliation = reconciliation;
    }
    day(date) {
        const parsed = dateField.safeParse(date);
        if (!parsed.success) {
            return this.reconciliation.day(businessDateIso(new Date()));
        }
        return this.reconciliation.day(parsed.data);
    }
    close(body, request) {
        const input = parseBody(closeSchema, body);
        return this.reconciliation.close({ date: input.date, riderId: input.riderId, handed: input.handed, reason: input.reason ?? '', note: input.note ?? '' }, request.user);
    }
    correct(id, body, request) {
        const input = parseBody(correctSchema, body);
        return this.reconciliation.correct(id, { handed: input.handed, reason: input.reason, note: input.note ?? '' }, request.user);
    }
};
__decorate([
    Get(),
    RequirePermission('billing.read'),
    __param(0, Query('date')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ReconciliationController.prototype, "day", null);
__decorate([
    Post('close'),
    RequirePermission('billing.write'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ReconciliationController.prototype, "close", null);
__decorate([
    Patch(':id'),
    RequirePermission('billing.read'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], ReconciliationController.prototype, "correct", null);
ReconciliationController = __decorate([
    Controller('reconciliation'),
    __param(0, Inject(ReconciliationService)),
    __metadata("design:paramtypes", [ReconciliationService])
], ReconciliationController);
export { ReconciliationController };
//# sourceMappingURL=reconciliation.controller.js.map