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
import { Body, Controller, Get, Headers, Inject, Post, Req, Res } from '@nestjs/common';
import { z } from 'zod';
import { loadEnv } from '../env.js';
import { parseBody } from '../parse.js';
import { AuthService } from './auth.service.js';
import { clearRefreshCookie, readCookie, setRefreshCookie, setTrustCookie } from './cookies.js';
import { RequirePermission, Public } from './metadata.js';
import { REFRESH_COOKIE, TRUST_COOKIE } from './policy.js';
import { RecoveryService } from './recovery.service.js';
const loginSchema = z.object({
    email: z.string().trim().min(3),
    password: z.string().min(1),
    totp: z
        .string()
        .trim()
        .optional()
        .transform((value) => (value === undefined || value.length === 0 ? undefined : value)),
    backupCode: z.string().trim().min(8).max(20).optional(),
    trustDevice: z.boolean().optional(),
    keep: z.boolean().optional(),
});
const forgotSchema = z.object({ email: z.string().trim().min(3).max(200) });
const resetSchema = z.object({
    token: z.string().trim().min(20).max(200),
    password: z.string().min(8).max(200),
});
const codeSchema = z.object({
    code: z.string().trim().min(6).max(8),
});
function clientOf(request) {
    const agent = request.headers['user-agent'];
    return { ip: request.ip, userAgent: Array.isArray(agent) ? agent[0] : agent };
}
let AuthController = class AuthController {
    auth;
    recovery;
    constructor(auth, recovery) {
        this.auth = auth;
        this.recovery = recovery;
    }
    async login(body, request, res) {
        const input = parseBody(loginSchema, body);
        const result = await this.auth.login(input.email, input.password, input.totp, {
            ...clientOf(request),
            backupCode: input.backupCode,
            trustDevice: input.trustDevice,
            keep: input.keep,
            trustToken: readCookie(request.headers.cookie, TRUST_COOKIE),
        });
        setRefreshCookie(res, result.refreshToken, loadEnv());
        if (result.trustToken) {
            setTrustCookie(res, result.trustToken, loadEnv());
        }
        return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
    }
    async refresh(cookie, request, res) {
        const result = await this.auth.refresh(readCookie(cookie, REFRESH_COOKIE), clientOf(request));
        setRefreshCookie(res, result.refreshToken, loadEnv());
        return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
    }
    async logout(cookie, res) {
        await this.auth.logout(readCookie(cookie, REFRESH_COOKIE));
        clearRefreshCookie(res, loadEnv());
        return { ok: true };
    }
    /** Always the same answer, given before the email goes out, so it cannot be used to find accounts. */
    forgot(body) {
        const input = parseBody(forgotSchema, body);
        void this.recovery.requestReset(input.email).catch((error) => {
            console.error(`Password reset: ${error instanceof Error ? error.message : 'failed'}`);
        });
        return { ok: true };
    }
    async reset(body) {
        const input = parseBody(resetSchema, body);
        await this.recovery.resetPassword(input.token, input.password);
        return { ok: true };
    }
    async security(request) {
        return {
            totpEnabled: await this.auth.totpOn(request.user.id),
            backupCodesLeft: await this.recovery.backupCodesLeft(request.user.id),
        };
    }
    backupCodes(request, body) {
        return this.recovery.createBackupCodes(request.user.id, parseBody(codeSchema, body).code);
    }
    me(request) {
        return request.user;
    }
    setupTotp(request) {
        return this.auth.beginTotp(request.user.id, request.user.email);
    }
    async confirmTotp(request, body) {
        const input = parseBody(codeSchema, body);
        await this.auth.confirmTotp(request.user.id, input.code);
        return { ok: true };
    }
    async disableTotp(request, body) {
        const input = parseBody(codeSchema, body);
        await this.auth.disableTotp(request.user.id, input.code);
        return { ok: true };
    }
};
__decorate([
    Public(),
    Post('login'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    Public(),
    Post('refresh'),
    __param(0, Headers('cookie')),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    Public(),
    Post('logout'),
    __param(0, Headers('cookie')),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    Public(),
    Post('password/forgot'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Object)
], AuthController.prototype, "forgot", null);
__decorate([
    Public(),
    Post('password/reset'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "reset", null);
__decorate([
    Get('security'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "security", null);
__decorate([
    Post('backup-codes'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "backupCodes", null);
__decorate([
    Get('me'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Object)
], AuthController.prototype, "me", null);
__decorate([
    Post('totp/setup'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "setupTotp", null);
__decorate([
    Post('totp/confirm'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "confirmTotp", null);
__decorate([
    Post('totp/disable'),
    RequirePermission('dashboard.read'),
    __param(0, Req()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "disableTotp", null);
AuthController = __decorate([
    Controller('auth'),
    __param(0, Inject(AuthService)),
    __param(1, Inject(RecoveryService)),
    __metadata("design:paramtypes", [AuthService,
        RecoveryService])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map