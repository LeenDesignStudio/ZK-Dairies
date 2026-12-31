// Realistic demo data on top of the base seed: names, history, invoices, payments, wallets, tickets, leads.
// Run `pnpm --filter @zk/db seed` first, then `pnpm --filter @zk/db demo`. It stops if invoices already exist.
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { createPrismaClient, fieldKeyFromEnv } from '../src/index.js';
import { Slot } from '../generated/prisma/client.js';

loadDotenv({ path: resolve(import.meta.dirname, '../../../.env') });
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error('DATABASE_URL is required');
}
if (process.env.NODE_ENV === 'production' || process.env.SEED_MODE === 'production') {
  throw new Error('The demo data is made up. It must not be loaded into a production database.');
}
const prisma = createPrismaClient(databaseUrl, fieldKeyFromEnv());

const TODAY = new Date(Date.UTC(2026, 11, 19));
const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const addDays = (date: Date, n: number): Date => new Date(date.getTime() + n * 86_400_000);
const iso = (date: Date): string => date.toISOString().slice(0, 10);

const names = [
  'Ayesha Khan', 'Bilal Ahmed', 'Fatima Raza', 'Hassan Sheikh', 'Sana Malik', 'Usman Tariq', 'Zainab Iqbal', 'Omar Farooq',
  'Hira Siddiqui', 'Kashif Mehdi', 'Maryam Aslam', 'Imran Butt', 'Nadia Hussain', 'Faisal Qureshi', 'Rabia Chaudhry',
  'Adeel Anwar', 'Mehwish Javed', 'Salman Rauf', 'Amna Saeed', 'Talha Mirza', 'Sidra Nawaz', 'Waqas Hameed',
  'Iqra Shah', 'Danish Rafique', 'Laiba Zafar', 'Haris Gill', 'Komal Yousaf', 'Junaid Akram', 'Anum Baig', 'Rizwan Cheema',
];
const streets = ['Street 7', 'Street 12', 'Block C', 'Main Boulevard', 'Street 3', 'Lane 5', 'Street 21', 'Block F'];

const tickets = [
  { who: 2, category: 'MISSED_DELIVERY', priority: 'HIGH', status: 'OPEN', subject: 'Milk not delivered this morning', body: 'Nobody came today and I was at home from 6 am.', reply: null },
  { who: 5, category: 'QUALITY', priority: 'HIGH', status: 'IN_PROGRESS', subject: 'Milk smelled sour', body: 'The pouch from yesterday evening smelled sour when I opened it.', reply: 'We are sorry. We have asked the dairy to check that batch and will credit the pouch.' },
  { who: 9, category: 'BILLING', priority: 'NORMAL', status: 'WAITING', subject: 'Invoice amount looks wrong', body: 'I was away for 3 days but the invoice charges every day.', reply: 'Could you send the dates you were away so we can correct it?' },
  { who: 13, category: 'ADDRESS', priority: 'LOW', status: 'RESOLVED', subject: 'Change delivery address', body: 'We moved to a new house in the same area.', reply: 'Done. Your address is updated from tomorrow.' },
  { who: 17, category: 'RIDER', priority: 'NORMAL', status: 'OPEN', subject: 'Rider rang the bell very late', body: 'The rider came after 9 am and rang the bell many times.', reply: null },
  { who: 21, category: 'DELIVERY', priority: 'NORMAL', status: 'CLOSED', subject: 'Leave pouches at the gate', body: 'Please leave the pouches in the cooler box at the gate.', reply: 'Noted on your address.' },
  { who: 24, category: 'COMPLAINT', priority: 'HIGH', status: 'IN_PROGRESS', subject: 'Charged twice for the same day', body: 'I see two charges for 15 December.', reply: 'We found the duplicate and have sent it for approval.' },
  { who: 27, category: 'OTHER', priority: 'LOW', status: 'OPEN', subject: 'Can I add yogurt?', body: 'Do you deliver yogurt with the morning milk?', reply: null },
] as const;

const leads = [
  { name: 'Shahid Mahmood', area: 'Johar Town', addressText: 'House 88, Block B, Johar Town, Lahore', status: 'OUT_OF_ZONE' },
  { name: 'Nimra Arif', area: 'Bahria Town', addressText: 'Street 4, Sector C, Bahria Town, Lahore', status: 'OUT_OF_ZONE' },
  { name: 'Tariq Jameel', area: 'Wapda Town', addressText: 'House 12, Block E1, Wapda Town, Lahore', status: 'CONTACTED' },
  { name: 'Samina Kauser', area: 'Faisal Town', addressText: 'House 45, Faisal Town, Lahore', status: 'OUT_OF_ZONE' },
  { name: 'Ali Hamza', area: 'Cantt', addressText: 'House 9, Sarwar Road, Lahore Cantt', status: 'NOT_INTERESTED' },
] as const;

async function main(): Promise<void> {
  if ((await prisma.invoice.count()) > 0) {
    console.log('Invoices already exist. Demo data was loaded before. Nothing changed.');
    return;
  }
  const customers = await prisma.customer.findMany({
    where: { id: { startsWith: 'cust_' } },
    orderBy: { id: 'asc' },
    include: { addresses: true, subscriptions: { include: { product: true } }, wallet: true },
  });
  if (customers.length < 30) {
    throw new Error('Run the base seed first.');
  }
  const riders = await prisma.rider.findMany({ include: { zones: true } });
  const riderOf = (zoneId: string): string | null => riders.find((rider) => rider.zones.some((zone) => zone.id === zoneId))?.id ?? null;
  const support = await prisma.user.findUnique({ where: { email: 'support.agent@zk.test' } });

  // Names, addresses, billing mode.
  for (const [index, customer] of customers.entries()) {
    const wallet = index % 3 === 2;
    await prisma.customer.update({
      where: { id: customer.id },
      data: { name: names[index] ?? customer.name, billingMode: wallet ? 'WALLET' : 'INVOICE', createdAt: addDays(day('2026-11-20'), -(index % 20)) },
    });
    const address = customer.addresses[0];
    const zoneName = address ? (await prisma.zone.findUnique({ where: { id: address.zoneId } }))?.name ?? '' : '';
    if (address) {
      await prisma.address.update({
        where: { id: address.id },
        data: { text: `House ${10 + index * 3}, ${streets[index % streets.length]}, ${zoneName}, Lahore` },
      });
    }
  }

  // Past deliveries from 5 Dec to 16 Dec, then settle 17 and 18 Dec and part of today.
  for (const customer of customers) {
    const sub = customer.subscriptions[0];
    const address = customer.addresses[0];
    if (!sub || !address) {
      continue;
    }
    const rows = [];
    for (let offset = 14; offset >= 3; offset -= 1) {
      rows.push({
        subscriptionId: sub.id,
        date: addDays(TODAY, -offset),
        slot: sub.slot,
        zoneId: address.zoneId,
        qty: sub.qtyPerDay,
        unitPrice: sub.product.price,
        status: 'DELIVERED' as const,
        riderId: riderOf(address.zoneId),
      });
    }
    await prisma.delivery.createMany({ data: rows, skipDuplicates: true });
  }
  const deliveries = await prisma.delivery.findMany({ where: { date: { lt: TODAY } }, include: { subscription: { include: { product: true } } } });
  let n = 0;
  for (const delivery of deliveries) {
    n += 1;
    const status = n % 41 === 0 ? 'MISSED' : n % 67 === 0 ? 'FAILED' : 'DELIVERED';
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        status,
        unitPrice: delivery.subscription.product.price,
        riderId: riderOf(delivery.zoneId),
        failureReason: status === 'FAILED' ? 'Customer asked to skip' : status === 'MISSED' ? 'Not home' : null,
      },
    });
  }
  const todays = await prisma.delivery.findMany({ where: { date: TODAY, slot: Slot.MORNING }, include: { subscription: { include: { product: true } } } });
  for (const [index, delivery] of todays.entries()) {
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        unitPrice: delivery.subscription.product.price,
        riderId: riderOf(delivery.zoneId),
        status: index % 5 === 4 ? 'OUT' : 'DELIVERED',
      },
    });
  }

  // Weekly invoices for 7-13 Dec (invoice customers) and wallet history (wallet customers).
  const periodStart = day('2026-12-07');
  const periodEnd = day('2026-12-13');
  let paidIndex = 0;
  for (const [index, customer] of customers.entries()) {
    const sub = customer.subscriptions[0];
    if (!sub) {
      continue;
    }
    const mine = await prisma.delivery.findMany({ where: { subscriptionId: sub.id, status: 'DELIVERED', date: { lte: TODAY } }, orderBy: { date: 'asc' } });
    if (index % 3 === 2) {
      const wallet = customer.wallet;
      if (!wallet) {
        continue;
      }
      const charges = mine.reduce((sum, row) => sum + row.qty * (row.unitPrice ?? 0), 0);
      const topUp = Math.ceil((charges + 30_000 + (index % 5) * 50_000) / 100_000) * 100_000;
      await prisma.ledgerEntry.create({ data: { walletId: wallet.id, amount: topUp, type: 'TOPUP', refType: 'DEMO', idempotencyKey: `demo:topup:${customer.id}`, createdAt: day('2026-12-04') } });
      for (const row of mine) {
        await prisma.ledgerEntry.create({ data: { walletId: wallet.id, amount: -row.qty * (row.unitPrice ?? 0), type: 'DELIVERY_CHARGE', refType: 'DELIVERY', refId: row.id, idempotencyKey: `demo:charge:${row.id}`, createdAt: addDays(row.date, 0) } });
      }
      await prisma.wallet.update({ where: { id: wallet.id }, data: { balance: topUp - charges, minBalance: 20_000 } });
      continue;
    }
    const week = mine.filter((row) => row.date >= periodStart && row.date <= periodEnd);
    const total = week.reduce((sum, row) => sum + row.qty * (row.unitPrice ?? 0), 0);
    if (total === 0) {
      continue;
    }
    const state = paidIndex % 5; // 0,1,2 paid, 3 waiting proof, 4 overdue
    paidIndex += 1;
    const invoice = await prisma.invoice.create({
      data: {
        customerId: customer.id,
        periodStart,
        periodEnd,
        total,
        status: state <= 2 ? 'PAID' : 'ISSUED',
        issuedAt: day('2026-12-14'),
        lines: { create: { productId: sub.productId, description: `${sub.product.name} ${sub.product.unit} · ${week.length} days`, qty: week.reduce((sum, row) => sum + row.qty, 0), unitPrice: sub.product.price, amount: total } },
      },
    });
    if (state <= 2) {
      await prisma.payment.create({
        data: { customerId: customer.id, invoiceId: invoice.id, method: state === 0 ? 'CASH' : 'BANK_TRANSFER', amount: total, reference: state === 0 ? null : `TRX${48210 + index}`, status: 'CONFIRMED', createdAt: addDays(day('2026-12-15'), state) },
      });
    } else if (state === 3) {
      await prisma.payment.create({
        data: { customerId: customer.id, invoiceId: invoice.id, method: 'BANK_TRANSFER', amount: total, reference: `TRX${51730 + index}`, status: 'PENDING', createdAt: addDays(TODAY, -1) },
      });
    }
  }

  // Tickets with a conversation.
  for (const spec of tickets) {
    const customer = customers[spec.who];
    if (!customer) {
      continue;
    }
    const created = addDays(TODAY, -(spec.who % 5));
    const ticket = await prisma.ticket.create({
      data: {
        customerId: customer.id,
        subject: spec.subject,
        status: spec.status,
        category: spec.category,
        priority: spec.priority,
        assigneeId: spec.status === 'OPEN' ? null : support?.id ?? null,
        slaDueAt: new Date(created.getTime() + 28 * 3_600_000),
        createdAt: created,
      },
    });
    await prisma.ticketMessage.create({ data: { ticketId: ticket.id, body: spec.body, createdAt: created } });
    if (spec.reply) {
      await prisma.ticketMessage.create({ data: { ticketId: ticket.id, authorUserId: support?.id ?? null, body: spec.reply, createdAt: new Date(created.getTime() + 3_600_000) } });
    }
  }

  // Leads and an upcoming holiday.
  for (const [index, lead] of leads.entries()) {
    await prisma.lead.upsert({
      where: { phone: `+92321555${String(index).padStart(4, '0')}` },
      create: { phone: `+92321555${String(index).padStart(4, '0')}`, ...lead, flowToken: `demo-lead-${index}`, lat: '31.4697', lng: '74.2728' },
      update: {},
    });
  }
  if ((await prisma.holiday.count({ where: { date: day('2026-12-25') } })) === 0) {
    await prisma.holiday.create({ data: { date: day('2026-12-25'), name: 'Quaid-e-Azam Day', notify: false } });
  }
  console.log(`Demo data loaded: ${customers.length} customers, ${await prisma.invoice.count()} invoices, ${await prisma.payment.count()} payments, ${await prisma.ticket.count()} tickets, ${await prisma.lead.count()} leads.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
