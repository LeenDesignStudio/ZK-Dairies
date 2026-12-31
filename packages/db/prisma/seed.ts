import { PERMISSIONS, ROLE_PERMISSIONS, isPermission, isStaffRole } from '@zk/shared';
import argon2 from 'argon2';
import { config as loadDotenv } from 'dotenv';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrismaClient, fieldKeyFromEnv } from '../src/index.js';
import { Language, Slot, StaffRole } from '../generated/prisma/client.js';

const SEED_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$Lu5DCeqSUIUu/8/ALwp1eQ$bmf5/8E84XGS5CxxfPlq9qaHAFROvU5m81Qg+yYBtOI';

loadDotenv({ path: resolve(import.meta.dirname, '../../../.env') });

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error('DATABASE_URL is required to seed');
}

const prisma = createPrismaClient(databaseUrl, fieldKeyFromEnv());

/**
 * SEED_MODE=production sets up a real dairy: roles, zones, products and settings, plus one
 * super admin from SEED_ADMIN_EMAIL / SEED_ADMIN_NAME / SEED_ADMIN_PASSWORD. It skips the
 * sample staff (who share a known password), riders and customers.
 */
const PRODUCTION = process.env.SEED_MODE === 'production';

async function seedOwner(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !name || !password) {
    throw new Error('SEED_MODE=production needs SEED_ADMIN_EMAIL, SEED_ADMIN_NAME and SEED_ADMIN_PASSWORD');
  }
  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { code: StaffRole.SUPER_ADMIN } });
  const existing = await prisma.user.findUnique({ where: { email } });
  // Never reset the password of an owner that already exists: running the seed again is safe.
  const user = existing ?? (await prisma.user.create({ data: { email, name, passwordHash: await argon2.hash(password) } }));
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    create: { userId: user.id, roleId: role.id },
    update: {},
  });
  console.info(existing ? `Owner ${email} already exists; password left as it was.` : `Created owner ${email}.`);
}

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

// Real neighbourhood outlines from OpenStreetMap (© OpenStreetMap contributors, ODbL):
// DHA is DHA Phase 5 (way 1267594352), Gulberg is way 626975669, Model Town is way 627246938.
// Each lat/lng is a demo address point inside its zone.
type AreaFile = { id: string; name: string; source: string; polygon: { type: 'Polygon'; coordinates: number[][][] } };

/**
 * The rest of Lahore: main neighbourhoods with outlines from OpenStreetMap (© OpenStreetMap
 * contributors, ODbL; each entry keeps its way or relation id in `source`), and "Lahore (other)",
 * the Lahore District boundary, so an address anywhere in the district has a zone. The smallest
 * zone containing a point wins, so the named areas take precedence over the fallback.
 * Only missing zones are created; a zone already in the database is left as staff set it.
 */
function lahoreAreas(): AreaFile[] {
  const raw: unknown = JSON.parse(readFileSync(resolve(import.meta.dirname, 'lahore-areas.json'), 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error('lahore-areas.json must be a list');
  }
  return raw.map((item: unknown) => {
    const area = item as Partial<AreaFile>;
    const ring = area.polygon?.coordinates?.[0];
    if (typeof area.id !== 'string' || typeof area.name !== 'string' || area.polygon?.type !== 'Polygon' || !Array.isArray(ring) || ring.length < 4) {
      throw new Error(`Bad area in lahore-areas.json: ${JSON.stringify(area.name ?? area.id)}`);
    }
    return area as AreaFile;
  });
}

async function seedLahoreAreas(): Promise<void> {
  for (const area of lahoreAreas()) {
    await prisma.zone.upsert({
      where: { name: area.name },
      create: { id: area.id, name: area.name, polygon: area.polygon, active: true, slots: [Slot.MORNING, Slot.EVENING] },
      update: {},
    });
  }
}

const zones = [
  {
    id: 'zone_dha',
    name: 'DHA',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.432071, 31.46657],
          [74.428287, 31.463749],
          [74.422491, 31.459474],
          [74.423531, 31.458513],
          [74.422832, 31.456666],
          [74.423919, 31.456259],
          [74.42408, 31.456918],
          [74.425329, 31.458766],
          [74.424492, 31.459533],
          [74.423939, 31.459872],
          [74.425748, 31.461103],
          [74.428027, 31.46044],
          [74.427395, 31.45906],
          [74.42894, 31.45884],
          [74.426693, 31.453484],
          [74.423748, 31.452178],
          [74.423263, 31.452299],
          [74.42324, 31.452171],
          [74.423089, 31.452186],
          [74.423057, 31.45202],
          [74.422239, 31.452034],
          [74.421022, 31.451942],
          [74.421463, 31.454362],
          [74.420899, 31.455036],
          [74.419705, 31.455153],
          [74.419489, 31.454542],
          [74.42038, 31.451621],
          [74.420379, 31.450933],
          [74.41935, 31.450642],
          [74.418029, 31.45074],
          [74.417385, 31.451042],
          [74.416774, 31.451344],
          [74.416387, 31.451729],
          [74.415957, 31.452267],
          [74.415905, 31.452333],
          [74.415905, 31.453184],
          [74.415935, 31.453818],
          [74.415956, 31.454248],
          [74.416608, 31.455455],
          [74.414215, 31.4557],
          [74.414019, 31.454258],
          [74.412938, 31.454314],
          [74.413291, 31.455303],
          [74.413681, 31.455144],
          [74.413747, 31.455694],
          [74.413467, 31.455787],
          [74.413402, 31.456211],
          [74.413542, 31.458177],
          [74.413137, 31.458346],
          [74.412969, 31.459477],
          [74.412511, 31.459299],
          [74.412047, 31.458474],
          [74.409618, 31.458496],
          [74.40955, 31.458206],
          [74.409217, 31.458007],
          [74.408846, 31.457656],
          [74.408807, 31.457296],
          [74.408097, 31.457167],
          [74.408113, 31.457625],
          [74.407041, 31.457736],
          [74.406908, 31.457197],
          [74.406718, 31.456605],
          [74.406742, 31.456247],
          [74.406252, 31.456302],
          [74.406216, 31.456002],
          [74.405234, 31.455798],
          [74.405143, 31.455406],
          [74.403768, 31.45554],
          [74.403218, 31.456379],
          [74.402728, 31.457307],
          [74.402489, 31.457722],
          [74.402407, 31.457904],
          [74.402395, 31.457981],
          [74.402539, 31.458241],
          [74.402626, 31.458558],
          [74.402619, 31.458662],
          [74.402633, 31.45876],
          [74.402691, 31.458858],
          [74.402784, 31.459103],
          [74.402857, 31.459403],
          [74.402329, 31.459462],
          [74.402371, 31.459765],
          [74.402392, 31.45984],
          [74.401769, 31.459937],
          [74.401659, 31.459481],
          [74.401292, 31.459549],
          [74.40118, 31.459197],
          [74.401059, 31.458914],
          [74.400487, 31.45857],
          [74.400301, 31.45845],
          [74.400087, 31.458369],
          [74.39949, 31.458263],
          [74.3989, 31.458238],
          [74.398917, 31.458171],
          [74.39885, 31.458143],
          [74.398279, 31.45785],
          [74.39759, 31.457526],
          [74.396882, 31.457357],
          [74.395627, 31.45711],
          [74.394582, 31.456989],
          [74.394393, 31.456965],
          [74.394074, 31.456802],
          [74.393625, 31.45659],
          [74.393399, 31.457437],
          [74.393351, 31.457853],
          [74.393343, 31.458322],
          [74.393103, 31.460514],
          [74.392976, 31.463177],
          [74.392751, 31.46596],
          [74.392499, 31.467828],
          [74.393347, 31.46829],
          [74.396887, 31.469475],
          [74.397892, 31.469768],
          [74.399272, 31.470011],
          [74.400305, 31.470315],
          [74.40244, 31.470418],
          [74.403703, 31.470499],
          [74.405327, 31.470787],
          [74.406219, 31.470927],
          [74.405692, 31.469433],
          [74.405937, 31.469156],
          [74.406087, 31.469079],
          [74.406543, 31.468965],
          [74.407282, 31.468854],
          [74.408756, 31.468484],
          [74.409065, 31.468429],
          [74.415172, 31.468993],
          [74.415184, 31.469134],
          [74.414934, 31.469232],
          [74.415214, 31.470184],
          [74.414621, 31.470409],
          [74.415486, 31.471249],
          [74.416516, 31.472018],
          [74.416881, 31.472553],
          [74.417308, 31.472568],
          [74.417146, 31.472131],
          [74.418277, 31.471615],
          [74.418087, 31.471146],
          [74.417901, 31.470571],
          [74.418447, 31.470453],
          [74.418348, 31.47025],
          [74.417836, 31.47039],
          [74.417744, 31.470066],
          [74.418608, 31.469793],
          [74.419393, 31.469536],
          [74.419694, 31.470111],
          [74.419776, 31.470245],
          [74.42037, 31.470095],
          [74.420446, 31.470185],
          [74.420689, 31.470761],
          [74.420477, 31.470902],
          [74.420147, 31.471088],
          [74.420173, 31.471308],
          [74.420853, 31.473368],
          [74.421065, 31.47377],
          [74.419755, 31.474145],
          [74.419053, 31.474327],
          [74.418769, 31.4735],
          [74.418243, 31.473751],
          [74.417836, 31.473939],
          [74.417619, 31.474643],
          [74.418672, 31.47598],
          [74.419184, 31.475858],
          [74.420283, 31.475832],
          [74.420684, 31.476432],
          [74.421991, 31.475972],
          [74.422429, 31.475654],
          [74.422854, 31.476288],
          [74.424844, 31.475572],
          [74.424654, 31.474874],
          [74.423753, 31.47535],
          [74.423621, 31.474911],
          [74.423186, 31.475007],
          [74.42308, 31.474625],
          [74.422739, 31.473576],
          [74.422414, 31.472645],
          [74.422615, 31.472301],
          [74.423216, 31.471948],
          [74.423007, 31.4712],
          [74.423785, 31.471187],
          [74.424208, 31.471259],
          [74.425182, 31.471004],
          [74.42746, 31.470398],
          [74.428135, 31.470261],
          [74.428168, 31.470481],
          [74.432071, 31.46657],
        ],
      ],
    },
    lat: '31.463537',
    lng: '74.417561',
  },
  {
    id: 'zone_gulberg',
    name: 'Gulberg',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.341311, 31.510541],
          [74.34136, 31.511198],
          [74.345779, 31.518692],
          [74.345814, 31.518951],
          [74.346487, 31.518684],
          [74.346879, 31.518525],
          [74.347282, 31.518383],
          [74.347515, 31.518779],
          [74.348753, 31.518431],
          [74.349983, 31.518392],
          [74.350811, 31.518462],
          [74.351881, 31.518664],
          [74.351942, 31.516722],
          [74.351116, 31.513995],
          [74.351102, 31.51394],
          [74.350976, 31.513383],
          [74.350936, 31.513187],
          [74.350627, 31.511801],
          [74.350764, 31.511791],
          [74.35073, 31.511654],
          [74.350703, 31.511515],
          [74.350067, 31.509289],
          [74.349604, 31.507726],
          [74.349546, 31.507511],
          [74.348626, 31.507601],
          [74.347262, 31.508072],
          [74.341995, 31.510254],
          [74.341311, 31.510541],
        ],
      ],
    },
    lat: '31.512659',
    lng: '74.346804',
  },
  {
    id: 'zone_model_town',
    name: 'Model Town',
    polygon: {
      type: 'Polygon',
      coordinates: [
        [
          [74.333019, 31.49996],
          [74.331646, 31.499689],
          [74.325164, 31.498451],
          [74.325393, 31.497465],
          [74.325408, 31.49699],
          [74.32535, 31.495875],
          [74.324815, 31.495773],
          [74.324854, 31.495625],
          [74.324842, 31.495473],
          [74.324663, 31.495462],
          [74.324686, 31.495293],
          [74.324277, 31.495119],
          [74.323837, 31.495028],
          [74.323831, 31.49485],
          [74.322407, 31.494401],
          [74.32011, 31.493709],
          [74.315707, 31.492352],
          [74.312844, 31.491461],
          [74.312234, 31.490283],
          [74.309488, 31.491681],
          [74.304886, 31.48684],
          [74.309742, 31.474922],
          [74.310046, 31.474176],
          [74.310078, 31.473632],
          [74.3093, 31.472029],
          [74.315233, 31.469902],
          [74.316591, 31.470139],
          [74.317377, 31.470717],
          [74.31815, 31.470403],
          [74.319239, 31.470276],
          [74.32039, 31.470409],
          [74.321507, 31.47066],
          [74.321813, 31.470674],
          [74.322033, 31.470688],
          [74.323635, 31.47095],
          [74.32554, 31.471266],
          [74.3255, 31.471094],
          [74.325753, 31.471006],
          [74.325826, 31.471129],
          [74.326147, 31.471023],
          [74.326057, 31.470887],
          [74.32679, 31.470614],
          [74.326933, 31.470958],
          [74.328677, 31.47053],
          [74.330267, 31.469855],
          [74.330803, 31.469585],
          [74.332243, 31.469227],
          [74.335328, 31.470583],
          [74.335956, 31.470859],
          [74.336127, 31.470962],
          [74.336575, 31.471234],
          [74.337186, 31.471859],
          [74.337057, 31.472848],
          [74.33703, 31.472946],
          [74.337008, 31.473025],
          [74.336995, 31.473074],
          [74.33683, 31.473353],
          [74.337123, 31.473493],
          [74.336971, 31.473691],
          [74.336683, 31.47358],
          [74.336553, 31.473761],
          [74.337046, 31.474006],
          [74.336955, 31.474146],
          [74.336926, 31.474133],
          [74.336784, 31.474221],
          [74.336385, 31.474024],
          [74.335986, 31.474558],
          [74.335836, 31.474759],
          [74.335334, 31.475454],
          [74.335288, 31.475514],
          [74.335217, 31.475563],
          [74.335331, 31.47563],
          [74.335313, 31.475662],
          [74.335356, 31.47568],
          [74.335843, 31.475888],
          [74.335725, 31.476109],
          [74.336229, 31.476233],
          [74.336562, 31.476136],
          [74.336636, 31.476115],
          [74.337132, 31.475971],
          [74.337018, 31.47554],
          [74.338081, 31.475216],
          [74.338335, 31.475652],
          [74.339465, 31.475108],
          [74.339851, 31.474922],
          [74.341023, 31.474294],
          [74.34114, 31.474231],
          [74.342229, 31.473189],
          [74.34383, 31.473747],
          [74.343948, 31.473804],
          [74.344112, 31.473884],
          [74.333019, 31.49996],
        ],
      ],
    },
    lat: '31.490000',
    lng: '74.320000',
  },
] as const;

const products = [
  { id: 'product_1l', name: 'Full cream milk', unit: '1L', price: 28_000, category: 'MILK', reorderAt: 400 },
  { id: 'product_500ml', name: 'Full cream milk', unit: '0.5L', price: 15_000, category: 'MILK', reorderAt: 200 },
] as const;

// Add-on items from the product design. Staff can change the price and hide them.
const addons = [
  { id: 'product_yogurt', name: 'Yogurt', unit: '1 kg', price: 32_000, category: 'YOGURT', reorderAt: 80 },
  { id: 'product_butter', name: 'Butter', unit: '200 g', price: 45_000, category: 'BUTTER_GHEE', reorderAt: 40 },
  { id: 'product_ghee', name: 'Desi ghee', unit: '1 kg', price: 240_000, category: 'BUTTER_GHEE', reorderAt: 10 },
  { id: 'product_cream', name: 'Fresh cream', unit: '200 ml', price: 22_000, category: 'BUTTER_GHEE', reorderAt: 20 },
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
    if (PRODUCTION) {
      continue;
    }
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
  if (PRODUCTION) {
    await seedOwner();
  }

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

  await seedLahoreAreas();

  for (const product of products) {
    await prisma.product.upsert({
      where: { id: product.id },
      create: product,
      update: { name: product.name, unit: product.unit, price: product.price, category: product.category, active: true },
    });
  }

  for (const product of addons) {
    await prisma.product.upsert({
      where: { id: product.id },
      create: { ...product, addon: true },
      update: { category: product.category },
    });
  }

  // Signup referral starting point: a friend saves Rs 10 on each kg or litre in the first order.
  // Only created when missing, so a rate staff changed is kept.
  for (const productId of ['product_1l', 'product_yogurt', 'product_ghee']) {
    await prisma.referralRate.upsert({ where: { productId }, create: { productId, perUnit: 1_000 }, update: {} });
  }

  // Sample riders and customers are for development only.
  for (const rider of PRODUCTION ? [] : riders) {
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

  for (let index = 1; index <= (PRODUCTION ? 0 : 30); index += 1) {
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
        isDefault: true,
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
