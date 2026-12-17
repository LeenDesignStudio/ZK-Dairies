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
import { Body, Controller, Get, Inject, Post, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { InventoryService, parseInventoryDate } from './inventory.service.js';
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const receiveSchema = z.object({
    date: dateField,
    productId: z.string().trim().min(1),
    qty: z.number().int().positive().max(100000),
    expiry: dateField,
    source: z.string().trim().min(1).max(120),
});
const moveSchema = z.object({
    type: z.enum(['RETURN', 'WASTE']),
    productId: z.string().trim().min(1),
    qty: z.number().int().positive().max(100000),
    date: dateField,
    batchId: z.string().trim().min(1).optional(),
});
const temperatureSchema = z.object({
    temperature: z.string().regex(/^-?\d+(\.\d{1,2})?$/),
    location: z.string().trim().min(1).max(120),
    recordedAt: z
        .string()
        .refine((value) => !Number.isNaN(Date.parse(value)), 'invalid')
        .optional(),
    batchId: z.string().trim().min(1).optional(),
});
let InventoryController = class InventoryController {
    inventory;
    constructor(inventory) {
        this.inventory = inventory;
    }
    board(date) {
        return this.inventory.board(parseInventoryDate(date));
    }
    receive(body) {
        return this.inventory.receive(parseBody(receiveSchema, body));
    }
    move(body) {
        return this.inventory.move(parseBody(moveSchema, body));
    }
    temperature(body, request) {
        return this.inventory.temperature(parseBody(temperatureSchema, body), request.user.id);
    }
};
__decorate([
    Get(),
    RequirePermission('inventory.read'),
    __param(0, Query('date')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "board", null);
__decorate([
    Post('batches'),
    RequirePermission('inventory.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "receive", null);
__decorate([
    Post('movements'),
    RequirePermission('inventory.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "move", null);
__decorate([
    Post('temperatures'),
    RequirePermission('inventory.write'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], InventoryController.prototype, "temperature", null);
InventoryController = __decorate([
    Controller('inventory'),
    __param(0, Inject(InventoryService)),
    __metadata("design:paramtypes", [InventoryService])
], InventoryController);
export { InventoryController };
//# sourceMappingURL=inventory.controller.js.map