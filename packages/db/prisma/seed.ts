import { PERMISSIONS, ROLE_PERMISSIONS, isPermission, isStaffRole } from '@zk/shared';
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { createPrismaClient } from '../src/index.js';
import { Language, Slot, StaffRole } from '../generated/prisma/client.js';

const SEED_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$Lu5DCeqSUIUu/8/ALwp1eQ$bmf5/8E84XGS5CxxfPlq9qaHAFROvU5m81Qg+yYBtOI';

loadDotenv({ path: resolve(import.meta.dirname, '../../../.env') });

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error('DATABASE_URL is required to seed');
}

const prisma = createPrismaClient(databaseUrl);

const START_DATE = new Date(Date.UTC(2026, 2, 1));

const roles: { id: string; code: StaffRole; name: string; email: string; userName: string }[] = [
  {
    id: 'role_super_admin',
    code: StaffRole.SUPER_ADMIN,
    name: 'Super admin',
    email: 'super.admin@zk.test',
    userName: 'Super Admin',
  },
  {
    id: 'role_ops_manager',
    code: StaffRole.OPS_MANAGER,
    name: 'Operations manager',
    email: 'ops.manager@zk.test',
    userName: 'Operations Manager',
  },
  {
    id: 'role_dispatcher',
    code: StaffRole.DISPATCHER,
    name: 'Dispatcher',
    email: 'dispatcher@zk.test',
    userName: 'Dispatcher',
  },
  {
    id: 'role_billing',
    code: StaffRole.BILLING,
    name: 'Billing',
    email: 'billing@zk.test',
    userName: 'Billing',
  },
  {
    id: 'role_support',
    code: StaffRole.SUPPORT_AGENT,
    name: 'Support agent',
    email: 'support.agent@zk.test',
    userName: 'Support Agent',
  },
  {
    id: 'role_viewer',
    code: StaffRole.VIEWER,
    name: 'Viewer',
    email: 'viewer@zk.test',
    userName: 'Viewer',
  },
];

const zones = [
  {
    id: 'zone_dha',
    name: 'DHA',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.4, 31.45],
          [74.48, 31.45],
          [74.48, 31.52],
          [74.4, 31.52],
          [74.4, 31.45],
        ],
      ],
    },
    lat: '31.480000',
    lng: '74.440000',
  },
  {
    id: 'zone_gulberg',
    name: 'Gulberg',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.33, 31.5],
          [74.38, 31.5],
          [74.38, 31.55],
          [74.33, 31.55],
          [74.33, 31.5],
        ],
      ],
    },
    lat: '31.520000',
    lng: '74.350000',
  },
  {
    id: 'zone_model_town',
    name: 'Model Town',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.3, 31.47],
          [74.35, 31.47],
          [74.35, 31.51],
          [74.3, 31.51],
          [74.3, 31.47],
        ],
      ],
    },
    lat: '31.490000',
    lng: '74.320000',
  },
] as const;

const products = [
  { id: 'product_1l', name: 'Full cream milk', unit: '1L', price: 28_000 },
  { id: 'product_500ml', name: 'Full cream milk', unit: '0.5L', price: 15_000 },
] as const;

const riders = [
  { id: 'rider_01', name: 'Ali Raza', phone: '+923009990001', zoneId: 'zone_dha' },
  { id: 'rider_02', name: 'Usman Khan', phone: '+923009990002', zoneId: 'zone_gulberg' },
  { id: 'rider_03', name: 'Bilal Ahmed', phone: '+923009990003', zoneId: 'zone_model_town' },
] as const;

export async function main(): Promise<void> {
  for (const role of roles) {
    await prisma.role.upsert({
      where: { code: role.code },
      create: { id: role.id, code: role.code, name: role.name },
      update: { name: role.name },
    });
    const user = await prisma.user.upsert({
      where: { email: role.email },
      create: {
        id: `user_${role.code.toLowerCase()}`,
        email: role.email,
        name: role.userName,
        passwordHash: SEED_PASSWORD_HASH,
      },
      update: { name: role.userName, active: true, passwordHash: SEED_PASSWORD_HASH },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });
  }

  await seedAccess();

  for (const zone of zones) {
    await prisma.zone.upsert({
      where: { name: zone.name },
      create: {
        id: zone.id,
        name: zone.name,
        polygon: zone.polygon,
        active: true,
        slots: [Slot.MORNING, Slot.EVENING],
      },
      update: {
        polygon: zone.polygon,
        active: true,
        slots: [Slot.MORNING, Slot.EVENING],
      },
    });
  }

  for (const product of products) {
    await prisma.product.upsert({
      where: { id: product.id },
      create: product,
      update: { name: product.name, unit: product.unit, price: product.price, active: true },
    });
  }

  for (const rider of riders) {
    await prisma.rider.upsert({
      where: { phone: rider.phone },
      create: {
        id: rider.id,
        name: rider.name,
        phone: rider.phone,
        active: true,
        zones: { connect: [{ id: rider.zoneId }] },
      },
      update: {
        name: rider.name,
        active: true,
        zones: { set: [{ id: rider.zoneId }] },
      },
    });
  }

  for (let index = 1; index <= 30; index += 1) {
    const zone = zones[(index - 1) % zones.length];
    if (zone === undefined) {
      throw new Error('Zone list is empty');
    }
    const product = products[(index - 1) % products.length];
    if (product === undefined) {
      throw new Error('Product list is empty');
    }
    const phone = `+92300111${String(index).padStart(4, '0')}`;
    const customerId = `cust_${String(index).padStart(2, '0')}`;
    const addressId = `addr_${String(index).padStart(2, '0')}`;
    const subscriptionId = `sub_${String(index).padStart(2, '0')}`;
    const slot = index % 2 === 0 ? Slot.EVENING : Slot.MORNING;
    const language = index % 3 === 0 ? Language.UR : Language.EN;

    await prisma.customer.upsert({
      where: { phone },
      create: {
        id: customerId,
        name: `Customer ${index}`,
        phone,
        whatsappOptIn: true,
        language,
        status: 'ACTIVE',
      },
      update: { name: `Customer ${index}`, whatsappOptIn: true, language, status: 'ACTIVE' },
    });

    await prisma.wallet.upsert({
      where: { customerId },
      create: {
        id: `wal_${customerId}`,
        customerId,
        balance: 0,
        minBalance: 0,
        creditLimit: 0,
        autoTopUp: false,
        status: 'ACTIVE',
      },
      update: {},
    });

    await prisma.address.upsert({
      where: { id: addressId },
      create: {
        id: addressId,
        customerId,
        zoneId: zone.id,
        label: 'Home',
        text: `House ${index}, ${zone.name}, Lahore`,
        lat: zone.lat,
        lng: zone.lng,
        instructions: index % 5 === 0 ? 'Leave at the gate' : null,
      },
      update: {
        customerId,
        zoneId: zone.id,
        text: `House ${index}, ${zone.name}, Lahore`,
        lat: zone.lat,
        lng: zone.lng,
      },
    });

    await prisma.subscription.upsert({
      where: { id: subscriptionId },
      create: {
        id: subscriptionId,
        customerId,
        addressId,
        productId: product.id,
        qtyPerDay: index % 4 === 0 ? 2 : 1,
        slot,
        startDate: START_DATE,
        status: 'ACTIVE',
      },
      update: {
        qtyPerDay: index % 4 === 0 ? 2 : 1,
        slot,
        status: 'ACTIVE',
        productId: product.id,
      },
    });
  }

  await prisma.setting.upsert({
    where: { key: 'cutoff.morning' },
    create: { key: 'cutoff.morning', value: '05:00' },
    update: { value: '05:00' },
  });
  await prisma.setting.upsert({
    where: { key: 'cutoff.evening' },
    create: { key: 'cutoff.evening', value: '14:00' },
    update: { value: '14:00' },
  });
  await prisma.setting.upsert({
    where: { key: 'cutoff.changes' },
    create: { key: 'cutoff.changes', value: '21:00' },
    update: { value: '21:00' },
  });
  const holidays = await prisma.setting.findUnique({ where: { key: 'holidays' } });
  if (!holidays) {
    await prisma.setting.create({ data: { key: 'holidays', value: [] } });
  }
  const depot = await prisma.setting.findUnique({ where: { key: 'depot' } });
  if (!depot) {
    await prisma.setting.create({ data: { key: 'depot', value: { lat: '31.5497', lng: '74.3436' } } });
  }
  await settingIfMissing('coldchain.min', 0);
  await settingIfMissing('coldchain.max', 4);
  await settingIfMissing('inventory.expiryDays', 3);
  await settingIfMissing('ticket.slaHours', 24);
  await settingIfMissing('billing.weekday', 1);
  await settingIfMissing('billing.hour', 6);
  await settingIfMissing('billing.reminderHour', 9);
  await settingIfMissing('billing.statementWeekday', 1);
  const reminderDays = await prisma.setting.findUnique({ where: { key: 'billing.reminderDays' } });
  if (!reminderDays) {
    await prisma.setting.create({ data: { key: 'billing.reminderDays', value: [2, 5, 7] } });
  }
  await templateIfMissing('weekly_invoice');
  await templateIfMissing('payment_reminder');
  await templateIfMissing('weekly_statement');
  await settingIfMissing('wallet.graceDays', 1);
  await settingIfMissing('wallet.lowBalancePaisa', 20000);
  await settingIfMissing('rewards.cashbackPercent', 0);
  await settingIfMissing('rewards.referralPaisa', 0);
  await settingIfMissing('rewards.velocityPerDay', 3);
  await textSettingIfMissing('notify.quietStart', '21:00');
  await textSettingIfMissing('notify.quietEnd', '08:00');
  await templateUnapproved('wallet_low_balance', ['balance']);
  await templateUnapproved('order_update', ['message']);
  await templateUnapproved('delivery_update', ['message']);
  await templateUnapproved('wallet_alert', ['message']);
  await templateUnapproved('payment_alert', ['message']);
  await templateUnapproved('reminder', ['message']);
  await templateUnapproved('campaign_message', ['message']);
}

async function templateIfMissing(name: string): Promise<void> {
  const row = await prisma.messageTemplate.findUnique({ where: { name_language: { name, language: 'EN' } } });
  if (!row) {
    await prisma.messageTemplate.create({ data: { name, language: 'EN', variables: [], approved: true } });
  }
}

async function templateUnapproved(name: string, variables: string[]): Promise<void> {
  for (const language of ['EN', 'UR'] as const) {
    const row = await prisma.messageTemplate.findUnique({ where: { name_language: { name, language } } });
    if (!row) {
      await prisma.messageTemplate.create({ data: { name, language, variables, approved: false } });
    }
  }
}

async function textSettingIfMissing(key: string, value: string): Promise<void> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) {
    await prisma.setting.create({ data: { key, value } });
  }
}

async function settingIfMissing(key: string, value: number): Promise<void> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) {
    await prisma.setting.create({ data: { key, value } });
  }
}

async function seedAccess(): Promise<void> {
  for (const code of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      create: { id: `perm_${code.split('.').join('_')}`, code },
      update: {},
    });
  }

  for (const role of roles) {
    if (!isStaffRole(role.code)) {
      continue;
    }
    const wanted = new Set<string>(ROLE_PERMISSIONS[role.code]);
    const current = await prisma.rolePermission.findMany({
      where: { roleId: role.id },
      include: { permission: true },
    });
    for (const row of current) {
      if (!wanted.has(row.permission.code)) {
        await prisma.rolePermission.delete({
          where: { roleId_permissionId: { roleId: role.id, permissionId: row.permissionId } },
        });
      }
    }
    for (const code of wanted) {
      if (!isPermission(code)) {
        continue;
      }
      const permission = await prisma.permission.findUnique({ where: { code } });
      if (!permission) {
        throw new Error(`Missing permission ${code}`);
      }
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        create: { roleId: role.id, permissionId: permission.id },
        update: {},
      });
    }
  }
}

const isDirectRun = process.argv[1]?.includes('seed');

if (isDirectRun) {
  main()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (error: unknown) => {
      console.error(error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
