import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { AuthUser } from './auth-user.js';
import { IS_PUBLIC, PERMISSION } from './metadata.js';
import { PermissionGuard } from './permission.guard.js';

const viewer: AuthUser = {
  id: 'user_viewer',
  email: 'viewer@zk.test',
  name: 'Viewer',
  roles: ['VIEWER'],
  permissions: ['dashboard.read', 'audit.read'],
};

function context(user: AuthUser | undefined): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guard(metadata: Record<string, unknown>): PermissionGuard {
  const reflector = {
    getAllAndOverride: (key: string) => metadata[key],
  } as unknown as Reflector;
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
