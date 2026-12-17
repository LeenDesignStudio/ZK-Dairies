import { PrismaClient } from '@zk/db';
import { type Permission, type StaffRole } from '@zk/shared';
export type PublicRole = {
    id: string;
    code: StaffRole;
    name: string;
    permissions: Permission[];
};
export declare class RolesService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    list(): Promise<PublicRole[]>;
    get(code: string): Promise<PublicRole>;
    setPermissions(code: string, permissions: Permission[]): Promise<PublicRole>;
}
//# sourceMappingURL=roles.service.d.ts.map