import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isStaffRole, type StaffRole } from '@zk/shared';
import { randomBytes } from 'node:crypto';
import { PASSWORDS, type Passwords } from '../auth/passwords.js';
import { RecoveryService } from '../auth/recovery.service.js';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  active: boolean;
  totpEnabled: boolean;
  /** Set until the person picks a password from the invite email. */
  invited: boolean;
  lastActive: string | null;
  roles: StaffRole[];
  team: string | null;
  branch: string | null;
};

const includeRoles = {
  roles: { include: { role: true } },
  refreshTokens: { select: { createdAt: true }, orderBy: { createdAt: 'desc' as const }, take: 1 },
} as const;

type UserRow = {
  id: string;
  email: string;
  name: string;
  active: boolean;
  totpEnabled: boolean;
  invitedAt: Date | null;
  team: string | null;
  branch: string | null;
  roles: { role: { code: string } }[];
  refreshTokens: { createdAt: Date }[];
};

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(PASSWORDS) private readonly passwords: Passwords,
    @Inject(RecoveryService) private readonly recovery: RecoveryService,
  ) {}

  async list(): Promise<PublicUser[]> {
    const users = await this.prisma.user.findMany({ orderBy: { email: 'asc' }, include: includeRoles });
    return users.map(toPublic);
  }

  async get(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id }, include: includeRoles });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return toPublic(user);
  }

  async create(input: {
    email: string;
    name: string;
    password: string;
    role: StaffRole;
    invitedAt?: Date;
  }): Promise<PublicUser> {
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
    } catch (error) {
      if (isUniqueConflict(error)) {
        throw new ConflictException('Email already exists');
      }
      throw error;
    }
  }

  /** The account gets a password nobody knows. The email link lets the person choose their own. */
  async invite(input: { email: string; name: string; role: StaffRole }): Promise<PublicUser> {
    const user = await this.create({ ...input, password: randomBytes(32).toString('base64url'), invitedAt: new Date() });
    await this.sendInvite(user);
    return user;
  }

  async inviteAgain(id: string): Promise<PublicUser> {
    const user = await this.get(id);
    if (!user.invited || !user.active) {
      throw new BadRequestException('That person has already signed up');
    }
    await this.sendInvite(user);
    return user;
  }

  private async sendInvite(user: PublicUser): Promise<void> {
    try {
      await this.recovery.invite(user);
    } catch (error) {
      console.error(`Invite email: ${error instanceof Error ? error.message : 'failed'}`);
      throw new BadRequestException('The person was added, but the invite email could not be sent. Send it again.');
    }
  }

  async update(
    id: string,
    input: { name?: string; active?: boolean; role?: StaffRole; team?: string | null; branch?: string | null },
  ): Promise<PublicUser> {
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

  private async roleByCode(code: StaffRole): Promise<{ id: string }> {
    const role = await this.prisma.role.findUnique({ where: { code } });
    if (!role) {
      throw new BadRequestException('Unknown role');
    }
    return role;
  }
}

function toPublic(user: UserRow): PublicUser {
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

function isUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
