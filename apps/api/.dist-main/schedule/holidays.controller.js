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
import { Body, Controller, Delete, Get, Inject, Param, Post, Put, Req } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { HolidaysService } from './holidays.service.js';
const holidaySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    name: z.string().trim().min(1).max(80),
    zoneIds: z.array(z.string().min(1)).max(100).default([]),
    slots: z
        .array(z.enum(['MORNING', 'EVENING']))
        .min(1)
        .max(2)
        .transform((slots) => [...new Set(slots)]),
    notify: z.boolean().default(false),
});
let HolidaysController = class HolidaysController {
    holidays;
    constructor(holidays) {
        this.holidays = holidays;
    }
    list() {
        return this.holidays.list();
    }
    async create(body) {
        const input = parseBody(holidaySchema, body);
        return { ...(await this.holidays.save(input, null)), ...input };
    }
    async update(id, body, request) {
        const input = parseBody(holidaySchema, body);
        request.auditBefore = await this.holidays.get(id);
        return { ...(await this.holidays.save(input, id)), ...input };
    }
    async remove(id, request) {
        request.auditBefore = await this.holidays.get(id);
        return this.holidays.remove(id);
    }
};
__decorate([
    Get(),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HolidaysController.prototype, "list", null);
__decorate([
    Post(),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], HolidaysController.prototype, "create", null);
__decorate([
    Put(':id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], HolidaysController.prototype, "update", null);
__decorate([
    Delete(':id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], HolidaysController.prototype, "remove", null);
HolidaysController = __decorate([
    Controller('holidays'),
    __param(0, Inject(HolidaysService)),
    __metadata("design:paramtypes", [HolidaysService])
], HolidaysController);
export { HolidaysController };
//# sourceMappingURL=holidays.controller.js.map