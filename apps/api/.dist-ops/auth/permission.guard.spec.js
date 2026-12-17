import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { IS_PUBLIC, PERMISSION } from './metadata.js';
import { PermissionGuard } from './permission.guard.js';
const viewer = {
    id: 'user_viewer',
    email: 'viewer@zk.test',
    name: 'Viewer',
    roles: ['VIEWER'],
    permissions: ['dashboard.read', 'audit.read'],
};
function context(user) {
    return {
        getHandler: () => 'handler',
        getClass: () => 'class',
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    };
}
function guard(metadata) {
    const reflector = {
        getAllAndOverride: (key) => metadata[key],
    };
    return new PermissionGuard(reflector);
}
describe('PermissionGuard', () => {
    it('allows a public route and a route with no permission', () => {
        expect(guard({ [IS_PUBLIC]: true }).canActivate(context(undefined))).toBe(true);
        expect(guard({}).canActivate(context(viewer))).toBe(true);
    });
    it('rejects a missing user and a role without the permission', () => {
        const roles = guard({ [PERMISSION]: 'roles.write' });
        expect(() => roles.canActivate(context(undefined))).toThrow(UnauthorizedException);
        expect(() => roles.canActivate(context(viewer))).toThrow(ForbiddenException);
    });
    it('allows a user who has the permission', () => {
        const allowed = guard({ [PERMISSION]: 'audit.read' });
        expect(allowed.canActivate(context(viewer))).toBe(true);
    });
});
