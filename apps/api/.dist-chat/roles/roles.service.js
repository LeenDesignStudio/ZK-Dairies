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
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isPermission, isStaffRole } from '@zk/shared';
let RolesService = class RolesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list() {
        const roles = await this.prisma.role.findMany({
            orderBy: { code: 'asc' },
            include: { permissions: { include: { permission: true } } },
        });
        return roles.flatMap((role) => {
            if (!isStaffRole(role.code)) {
                return [];
            }
            const permissions = role.permissions
                .map((row) => row.permission.code)
                .filter(isPermission);
            return [{ id: role.id, code: role.code, name: role.name, permissions }];
        });
    }
    async get(code) {
        const roles = await this.list();
        const role = roles.find((item) => item.code === code);
        if (!role) {
            throw new NotFoundException('Role not found');
        }
        return role;
    }
    async setPermissions(code, permissions) {
        if (code === 'SUPER_ADMIN') {
            throw new BadRequestException('The super admin role always keeps full access');
        }
        if (!isStaffRole(code)) {
            throw new NotFoundException('Role not found');
        }
        const role = await this.prisma.role.findUnique({ where: { code } });
        if (!role) {
            throw new NotFoundException('Role not found');
        }
        const unique = [...new Set(permissions)];
        await this.prisma.$transaction(async (tx) => {
            await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
            for (const permissionCode of unique) {
                const permission = await tx.permission.findUnique({ where: { code: permissionCode } });
                if (!permission) {
                    throw new BadRequestException('Unknown permission');
                }
                await tx.rolePermission.create({
                    data: { roleId: role.id, permissionId: permission.id },
                });
            }
        });
        return this.get(code);
    }
};
RolesService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PrismaClient])
], RolesService);
export { RolesService };
//# sourceMappingURL=roles.service.js.map