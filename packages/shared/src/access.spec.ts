import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, STAFF_ROLES, hasPermission, navFor, permissionsFor } from './access';

describe('staff access', () => {
  it('gives every permission to the super admin and none of the writes to a viewer', () => {
    expect(permissionsFor(['SUPER_ADMIN'])).toContain('roles.write');
    expect(hasPermission(['VIEWER'], 'users.write')).toBe(false);
    expect(hasPermission(['VIEWER'], 'audit.read')).toBe(true);
    expect(hasPermission(['DISPATCHER'], 'billing.write')).toBe(false);
    expect(hasPermission(['BILLING'], 'deliveries.write')).toBe(false);
    expect(hasPermission(['SUPPORT_AGENT'], 'users.read')).toBe(false);
  });

  it('gives each role a different menu', () => {
    const menus = STAFF_ROLES.map((role) => navFor([role]).map((item) => item.href).join(','));
    expect(new Set(menus).size).toBe(STAFF_ROLES.length);
    expect(navFor(['DISPATCHER']).map((item) => item.href)).toEqual([
      '/',
      '/reports', '/analytics',
      '/design',
      '/dispatch',
      '/deliveries',
      '/map',
      '/riders',
      '/zones',
      '/inventory',
      '/products',
    ]);
    expect(navFor(['BILLING']).map((item) => item.href)).toEqual([
      '/',
      '/reports', '/analytics',
      '/design',
      '/billing',
      '/wallet',
      '/promotions',
      '/reconciliation',
    ]);
    expect(navFor(['SUPPORT_AGENT']).map((item) => item.href)).toEqual([
      '/',
      '/reports', '/analytics',
      '/design',
      '/support',
      '/customers',
      '/segments',
      '/campaigns',
      '/templates',
    ]);
    expect(navFor(['SUPER_ADMIN'])).toHaveLength(NAV_ITEMS.length);
  });
});
