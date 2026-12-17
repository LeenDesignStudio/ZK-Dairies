export const STAFF_ROLES = [
  'SUPER_ADMIN',
  'OPS_MANAGER',
  'DISPATCHER',
  'BILLING',
  'SUPPORT_AGENT',
  'VIEWER',
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  'dashboard.read',
  'users.read',
  'users.write',
  'roles.read',
  'roles.write',
  'audit.read',
  'deliveries.read',
  'deliveries.write',
  'inventory.read',
  'inventory.write',
  'billing.read',
  'billing.write',
  'support.read',
  'support.write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  OPS_MANAGER: [
    'dashboard.read',
    'users.read',
    'audit.read',
    'deliveries.read',
    'deliveries.write',
    'inventory.read',
    'inventory.write',
    'billing.read',
    'support.read',
  ],
  DISPATCHER: ['dashboard.read', 'deliveries.read', 'deliveries.write', 'inventory.read', 'inventory.write'],
  BILLING: ['dashboard.read', 'billing.read', 'billing.write'],
  SUPPORT_AGENT: ['dashboard.read', 'support.read', 'support.write'],
  VIEWER: ['dashboard.read', 'audit.read', 'deliveries.read', 'billing.read', 'support.read', 'inventory.read'],
};

export const NAV_ITEMS = [
  { href: '/', key: 'admin.nav.home', permission: 'dashboard.read' },
  { href: '/reports', key: 'admin.nav.reports', permission: 'dashboard.read' },
  { href: '/analytics', key: 'admin.nav.analytics', permission: 'dashboard.read' },
  { href: '/design', key: 'admin.nav.design', permission: 'dashboard.read' },
  { href: '/dispatch', key: 'admin.nav.dispatch', permission: 'deliveries.read' },
  { href: '/deliveries', key: 'admin.nav.deliveries', permission: 'deliveries.read' },
  { href: '/map', key: 'admin.nav.map', permission: 'deliveries.read' },
  { href: '/riders', key: 'admin.nav.riders', permission: 'deliveries.read' },
  { href: '/zones', key: 'admin.nav.zones', permission: 'deliveries.read' },
  { href: '/inventory', key: 'admin.nav.inventory', permission: 'inventory.read' },
  { href: '/products', key: 'admin.nav.products', permission: 'inventory.read' },
  { href: '/billing', key: 'admin.nav.billing', permission: 'billing.read' },
  { href: '/wallet', key: 'admin.nav.wallet', permission: 'billing.read' },
  { href: '/promotions', key: 'admin.nav.promotions', permission: 'billing.read' },
  { href: '/reconciliation', key: 'admin.nav.reconciliation', permission: 'billing.read' },
  { href: '/support', key: 'admin.nav.support', permission: 'support.read' },
  { href: '/customers', key: 'admin.nav.customers', permission: 'support.read' },
  { href: '/segments', key: 'admin.nav.segments', permission: 'support.read' },
  { href: '/campaigns', key: 'admin.nav.campaigns', permission: 'support.read' },
  { href: '/templates', key: 'admin.nav.templates', permission: 'support.read' },
  { href: '/users', key: 'admin.nav.users', permission: 'users.read' },
  { href: '/holidays', key: 'admin.nav.holidays', permission: 'users.read' },
  { href: '/business', key: 'admin.nav.business', permission: 'users.read' },
  { href: '/security', key: 'admin.nav.security', permission: 'users.read' },
  { href: '/roles', key: 'admin.nav.roles', permission: 'roles.read' },
  { href: '/audit', key: 'admin.nav.audit', permission: 'audit.read' },
] as const satisfies readonly { href: string; key: string; permission: Permission }[];

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

export function permissionsFor(roles: readonly string[]): Permission[] {
  const granted = new Set<Permission>();
  for (const role of roles) {
    if (!isStaffRole(role)) {
      continue;
    }
    for (const permission of ROLE_PERMISSIONS[role]) {
      granted.add(permission);
    }
  }
  return [...granted];
}

export function hasPermission(roles: readonly string[], permission: Permission): boolean {
  return permissionsFor(roles).includes(permission);
}

export function navFor(roles: readonly string[]): (typeof NAV_ITEMS)[number][] {
  return NAV_ITEMS.filter((item) => hasPermission(roles, item.permission));
}
