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
import { Body, Controller, Get, Inject, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { RequirePermission } from '../auth/metadata.js';
import { PrivacyService } from './privacy.service.js';
let PrivacyController = class PrivacyController {
    privacy;
    constructor(privacy) {
        this.privacy = privacy;
    }
    requests() {
        return this.privacy.requests();
    }
    decide(id, body) {
        return this.privacy.decide(id, body);
    }
    download(id, request) {
        if (!request.user) {
            throw new UnauthorizedException('Sign in required');
        }
        return this.privacy.download(id, request.user.id);
    }
    flags() {
        return this.privacy.flags();
    }
    sessions() {
        return this.privacy.sessions();
    }
    revoke(id, body) {
        return this.privacy.revoke(id, body);
    }
};
__decorate([
    Get('requests'),
    RequirePermission('users.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "requests", null);
__decorate([
    Post('requests/:id'),
    RequirePermission('users.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "decide", null);
__decorate([
    Get('requests/:id/export'),
    RequirePermission('users.write'),
    __param(0, Param('id')),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "download", null);
__decorate([
    Get('flags'),
    RequirePermission('users.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "flags", null);
__decorate([
    Get('sessions'),
    RequirePermission('users.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "sessions", null);
__decorate([
    Post('sessions/:id/revoke'),
    RequirePermission('users.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PrivacyController.prototype, "revoke", null);
PrivacyController = __decorate([
    Controller('privacy'),
    __param(0, Inject(PrivacyService)),
    __metadata("design:paramtypes", [PrivacyService])
], PrivacyController);
export { PrivacyController };
//# sourceMappingURL=privacy.controller.js.map