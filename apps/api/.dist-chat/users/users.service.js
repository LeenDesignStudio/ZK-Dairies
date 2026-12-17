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
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isStaffRole } from '@zk/shared';
import { randomBytes } from 'node:crypto';
import { PASSWORDS } from '../auth/passwords.js';
import { RecoveryService } from '../auth/recovery.service.js';
const includeRoles = {
    roles: { include: { role: true } },
    refreshTokens: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
};
let UsersService = class UsersService {
    prisma;
    passwords;
    recovery;
    constructor(prisma, passwords, recovery) {
        this.prisma = prisma;
        this.passwords = passwords;
        this.recovery = recovery;
    }
    async list() {
        const users = await this.prisma.user.findMany({ orderBy: { email: 'asc' }, include: includeRoles });
        return users.map(toPublic);
    }
    async get(id) {
        const user = await this.prisma.user.findUnique({ where: { id }, include: includeRoles });
        if (!user) {
            throw new NotFoundException('User not found');
        }
        return toPublic(user);
    }
    async create(input) {
        const role = await this.roleByCode(input.role);
        try {
            const user = await this.prisma.user.create({
                data: {
                    email: input.email,
                    name: input.name,
                    passwordHash: await this.passwords.hash(input.password),
                    invitedAt: input.invitedAt ?? null,
                    roles: { create: { roleId: role.id } },
                },
                include: includeRoles,
            });
            return toPublic(user);
        }
        catch (error) {
            if (isUniqueConflict(error)) {
                throw new ConflictException('Email already exists');
            }
            throw error;
        }
    }
    /** The account gets a password nobody knows. The email link lets the person choose their own. */
    async invite(input) {
        const user = await this.create({ ...input, password: randomBytes(32).toString('base64url'), invitedAt: new Date() });
        await this.sendInvite(user);
        return user;
    }
    async inviteAgain(id) {
        const user = await this.get(id);
        if (!user.invited || !user.active) {
            throw new BadRequestException('That person has already signed up');
        }
        await this.sendInvite(user);
        return user;
    }
    async sendInvite(user) {
        try {
            await this.recovery.invite(user);
        }
        catch (error) {
            console.error(`Invite email: ${error instanceof Error ? error.message : 'failed'}`);
            throw new BadRequestException('The person was added, but the invite email could not be sent. Send it again.');
        }
    }
    async update(id, input) {
        await this.get(id);
        await this.prisma.user.update({
            where: { id },
            data: {
                ...(input.name === undefined ? {} : { name: input.name }),
                ...(input.active === undefined ? {} : { active: input.active }),
                ...(input.team === undefined ? {} : { team: input.team && input.team.length > 0 ? input.team : null }),
                ...(input.branch === undefined ? {} : { branch: input.branch && input.branch.length > 0 ? input.branch : null }),
            },
        });
        if (input.role !== undefined) {
            const role = await this.roleByCode(input.role);
            await this.prisma.userRole.deleteMany({ where: { userId: id } });
            await this.prisma.userRole.create({ data: { userId: id, roleId: role.id } });
        }
        return this.get(id);
    }
    async roleByCode(code) {
        const role = await this.prisma.role.findUnique({ where: { code } });
        if (!role) {
            throw new BadRequestException('Unknown role');
        }
        return role;
    }
};
UsersService = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(PASSWORDS)),
    __param(2, Inject(RecoveryService)),
    __metadata("design:paramtypes", [PrismaClient, Object, RecoveryService])
], UsersService);
export { UsersService };
function toPublic(user) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        active: user.active,
        totpEnabled: user.totpEnabled,
        invited: user.invitedAt !== null,
        lastActive: user.refreshTokens[0]?.createdAt.toISOString() ?? null,
        roles: user.roles.map((row) => row.role.code).filter(isStaffRole),
        team: user.team,
        branch: user.branch,
    };
}
function isUniqueConflict(error) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
//# sourceMappingURL=users.service.js.map