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
import { Body, Controller, Inject, Param, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermission, Public } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { RiderAuthService } from './rider-auth.service.js';
const phoneSchema = z.object({ phone: z.string().trim().min(8).max(20) });
const verifySchema = phoneSchema.extend({
    code: z.string().trim().regex(/^\d{6}$/),
    deviceId: z.string().trim().min(8).max(64),
    model: z.string().trim().min(1).max(80).optional(),
    platform: z.string().trim().min(1).max(40).optional(),
});
const checkSchema = z.object({ pendingToken: z.string().min(20).max(2000) });
const refreshSchema = z.object({ refreshToken: z.string().min(20), deviceId: z.string().trim().min(8).max(64).optional() });
let RiderAuthController = class RiderAuthController {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    requestCode(body, req) {
        const input = parseBody(phoneSchema, body);
        return this.auth.requestCode(input.phone, req.ip && req.ip.length > 0 ? req.ip : 'unknown');
    }
    verify(body) {
        const input = parseBody(verifySchema, body);
        return this.auth.verify(input.phone, input.code, input.deviceId, {
            ...(input.model ? { model: input.model } : {}),
            ...(input.platform ? { platform: input.platform } : {}),
        });
    }
    checkDevice(body) {
        const input = parseBody(checkSchema, body);
        return this.auth.checkDevice(input.pendingToken);
    }
    refresh(body) {
        const input = parseBody(refreshSchema, body);
        return this.auth.refresh(input.refreshToken, input.deviceId);
    }
    approve(id, request) {
        return this.auth.approve(id, request.user.id);
    }
};
__decorate([
    Public(),
    Post('auth/rider/otp'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RiderAuthController.prototype, "requestCode", null);
__decorate([
    Public(),
    Post('auth/rider/otp/verify'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RiderAuthController.prototype, "verify", null);
__decorate([
    Public(),
    Post('auth/rider/device'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RiderAuthController.prototype, "checkDevice", null);
__decorate([
    Public(),
    Post('auth/rider/refresh'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RiderAuthController.prototype, "refresh", null);
__decorate([
    RequirePermission('deliveries.write'),
    Post('riders/devices/:id/approve'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], RiderAuthController.prototype, "approve", null);
RiderAuthController = __decorate([
    Controller(),
    __param(0, Inject(RiderAuthService)),
    __metadata("design:paramtypes", [RiderAuthService])
], RiderAuthController);
export { RiderAuthController };
//# sourceMappingURL=rider-auth.controller.js.map