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
import { Body, Controller, Get, Headers, Inject, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { CustomerAuthService } from './customer-auth.service.js';
const phoneSchema = z.object({
    phone: z.string().trim().min(8).max(20),
    /** The app sends this so a new number can open an account after the code is checked. */
    signUp: z.boolean().optional(),
});
const verifySchema = phoneSchema.extend({
    code: z.string().trim().regex(/^\d{6}$/),
});
const refreshSchema = z.object({
    refreshToken: z.string().min(20),
});
let CustomerAuthController = class CustomerAuthController {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    requestCode(body, req) {
        const input = parseBody(phoneSchema, body);
        return this.auth.requestCode(input.phone, clientIp(req), input.signUp);
    }
    verify(body) {
        const input = parseBody(verifySchema, body);
        return input.signUp ? this.auth.verifyOrSignUp(input.phone, input.code) : this.auth.verify(input.phone, input.code);
    }
    refresh(body) {
        const input = parseBody(refreshSchema, body);
        return this.auth.refresh(input.refreshToken);
    }
    profile(header) {
        return this.auth.profile(header);
    }
    deleteAccount(header) {
        return this.auth.requestDeletion(header);
    }
    exportAccount(header) {
        return this.auth.requestExport(header);
    }
};
__decorate([
    Public(),
    Post('otp'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CustomerAuthController.prototype, "requestCode", null);
__decorate([
    Public(),
    Post('otp/verify'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CustomerAuthController.prototype, "verify", null);
__decorate([
    Public(),
    Post('otp/refresh'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CustomerAuthController.prototype, "refresh", null);
__decorate([
    Public(),
    Get('customer'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomerAuthController.prototype, "profile", null);
__decorate([
    Public(),
    Post('customer/deletion'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomerAuthController.prototype, "deleteAccount", null);
__decorate([
    Public(),
    Post('customer/export'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CustomerAuthController.prototype, "exportAccount", null);
CustomerAuthController = __decorate([
    Controller('auth'),
    __param(0, Inject(CustomerAuthService)),
    __metadata("design:paramtypes", [CustomerAuthService])
], CustomerAuthController);
export { CustomerAuthController };
function clientIp(req) {
    return req.ip && req.ip.length > 0 ? req.ip : 'unknown';
}
//# sourceMappingURL=customer-auth.controller.js.map