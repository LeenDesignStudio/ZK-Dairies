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
import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { isStaffRole } from '@zk/shared';
import { z } from 'zod';
import { RequirePermission } from '../auth/metadata.js';
import { parseBody } from '../parse.js';
import { UsersService } from './users.service.js';
const roleSchema = z.string().refine((value) => isStaffRole(value), 'Unknown role');
const createSchema = z.object({
    email: z.string().trim().min(3),
    name: z.string().trim().min(1).max(120),
    password: z.string().min(8).max(200),
    role: roleSchema,
});
const inviteSchema = z.object({
    email: z.string().trim().email().max(200),
    name: z.string().trim().min(1).max(120),
    role: roleSchema,
});
const labelSchema = z.string().trim().max(80);
const updateSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    active: z.boolean().optional(),
    role: roleSchema.optional(),
    team: labelSchema.nullable().optional(),
    branch: labelSchema.nullable().optional(),
});
let UsersController = class UsersController {
    users;
    constructor(users) {
        this.users = users;
    }
    list() {
        return this.users.list();
    }
    create(body) {
        return this.users.create(parseBody(createSchema, body));
    }
    invite(body) {
        return this.users.invite(parseBody(inviteSchema, body));
    }
    inviteAgain(id) {
        return this.users.inviteAgain(id);
    }
    async update(id, body, request) {
        request.auditBefore = await this.users.get(id);
        return this.users.update(id, parseBody(updateSchema, body));
    }
};
__decorate([
    Get(),
    RequirePermission('users.read'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "list", null);
__decorate([
    Post(),
    RequirePermission('users.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "create", null);
__decorate([
    Post('invite'),
    RequirePermission('users.write'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "invite", null);
__decorate([
    Post(':id/invite'),
    RequirePermission('users.write'),
    __param(0, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "inviteAgain", null);
__decorate([
    Patch(':id'),
    RequirePermission('users.write'),
    __param(0, Param('id')),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "update", null);
UsersController = __decorate([
    Controller('users'),
    __param(0, Inject(UsersService)),
    __metadata("design:paramtypes", [UsersService])
], UsersController);
export { UsersController };
//# sourceMappingURL=users.controller.js.map