import type { Permission, StaffRole } from '@zk/shared';
export type AuthUser = {
    id: string;
    email: string;
    name: string;
    roles: StaffRole[];
    permissions: Permission[];
};
//# sourceMappingURL=auth-user.d.ts.map