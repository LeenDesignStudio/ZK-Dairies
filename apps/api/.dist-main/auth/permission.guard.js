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
import { ForbiddenException, Inject, Injectable, UnauthorizedException, } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC, PERMISSION } from './metadata.js';
let PermissionGuard = class PermissionGuard {
    reflector;
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const targets = [context.getHandler(), context.getClass()];
        if (this.reflector.getAllAndOverride(IS_PUBLIC, targets)) {
            return true;
        }
        const required = this.reflector.getAllAndOverride(PERMISSION, targets);
        if (!required) {
            return true;
        }
        const request = context.switchToHttp().getRequest();
        if (!request.user) {
            throw new UnauthorizedException('Sign in required');
        }
        if (!request.user.permissions.includes(required)) {
            throw new ForbiddenException('Not allowed');
        }
        return true;
    }
};
PermissionGuard = __decorate([
    Injectable(),
    __param(0, Inject(Reflector)),
    __metadata("design:paramtypes", [Reflector])
], PermissionGuard);
export { PermissionGuard };
//# sourceMappingURL=permission.guard.js.map