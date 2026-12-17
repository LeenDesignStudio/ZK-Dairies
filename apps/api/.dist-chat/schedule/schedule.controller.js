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
import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { ScheduleService } from './schedule.service.js';
const holidaySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    marked: z.boolean(),
});
const riderSchema = z.object({
    riderId: z.string().min(1).nullable(),
});
let ScheduleController = class ScheduleController {
    schedule;
    constructor(schedule) {
        this.schedule = schedule;
    }
    view() {
        return this.schedule.view();
    }
    generate() {
        return this.schedule.generate();
    }
    holiday(body) {
        const input = parseBody(holidaySchema, body);
        return this.schedule.setHoliday(input.date, input.marked);
    }
    assign(id, body) {
        const input = parseBody(riderSchema, body);
        return this.schedule.assignRider(id, input.riderId);
    }
};
__decorate([
    Get(),
    RequirePermission('deliveries.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ScheduleController.prototype, "view", null);
__decorate([
    Post('generate'),
    RequirePermission('deliveries.write'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ScheduleController.prototype, "generate", null);
__decorate([
    Post('holidays'),
    RequirePermission('deliveries.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ScheduleController.prototype, "holiday", null);
__decorate([
    Patch(':id'),
    RequirePermission('deliveries.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ScheduleController.prototype, "assign", null);
ScheduleController = __decorate([
    Controller('deliveries'),
    __param(0, Inject(ScheduleService)),
    __metadata("design:paramtypes", [ScheduleService])
], ScheduleController);
export { ScheduleController };
//# sourceMappingURL=schedule.controller.js.map