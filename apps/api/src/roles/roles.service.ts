import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { isPermission, isStaffRole, type Permission, type StaffRole } from '@zk/shared';

export type PublicRole = {
  id: string;
  code: StaffRole;
  name: string;
  permissions: Permission[];
};

@Injectable()
export class RolesService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async list(): Promise<PublicRole[]> {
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

  async get(code: string): Promise<PublicRole> {
    const roles = await this.list();
    const role = roles.find((item) => item.code === code);
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    return role;
  }

  async setPermissions(code: string, permissions: Permission[]): Promise<PublicRole> {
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
}
