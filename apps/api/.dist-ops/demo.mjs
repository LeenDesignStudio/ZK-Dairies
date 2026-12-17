// Demo rows for the scratch database zk_ops only.
await import('./load-dotenv.js');
const { createPrismaClient } = await import(process.env.DBMOD);
const { randomUUID } = await import('node:crypto');
if (!process.env.DATABASE_URL.includes('/zk_ops')) throw new Error('wrong database');
const env = await import(process.env.ENVMOD);
const db = createPrismaClient(process.env.DATABASE_URL, env.fieldKey(env.loadEnv()));
const now = Date.now(), DAY = 86400000, MIN = 60000;
const kday = (n) => new Date(now + 5 * 3600000 - n * DAY).toISOString().slice(0, 10);
const day = (iso) => new Date(iso + 'T00:00:00.000Z');
const at = (iso, hm) => new Date(`${iso}T${hm}:00.000+05:00`);
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
for (const t of ['LedgerEntry']) await db.$executeRawUnsafe(`ALTER TABLE "${t}" DISABLE TRIGGER USER`);
for (const t of ['ProofOfDelivery','Rating','RewardReview','PromoRedemption','Referral','Notification','Campaign','Segment','LedgerEntry','Refund','Approval','GatewaySettlement','TopUp','OrderLine','Order','DataRequest','RiderPayout','RiderLocation','RiderShift','RiderDevice','RiderSession','CashCollection','DeviceToken','CustomerSession','ProductPrice','LoyaltyRule','StockMovement','InventoryBatch','SubscriptionChange','Pause','Ticket','Delivery','PromoCode'])
  await db.$executeRawUnsafe(`DELETE FROM "${t}"`);
const names = ['Ayesha Khan','Usman Tariq','Bilal Ahmed','Hamza Iqbal','Zara Butt','Omar Farooq','Sara Malik','Fatima Raza','Kashif Raza','Mehwish Ali','Ali Raza','Hira Saleem','Nadia Aslam','Imtiaz Shah','Rabia Noor','Tariq Mehmood','Sadia Anwar','Faisal Qureshi','Maryam Javed','Adeel Hussain','Kiran Baig','Waqar Younis','Saima Dar','Junaid Akram','Lubna Sheikh','Asad Mirza','Noor Fatima','Shahid Latif','Amna Rafiq','Zeeshan Haider'];
const customers = await db.customer.findMany({ orderBy: { id: 'asc' }, include: { wallet: true } });
for (const [i, c] of customers.entries()) await db.customer.update({ where: { id: c.id }, data: { name: names[i], billingMode: i % 4 === 3 ? 'INVOICE' : 'WALLET', whatsappOptIn: i % 3 !== 2, createdAt: at(kday(90 - i * 2), '11:00') } });
const riderRows = [['rider_01','Imran Malik',['zone_dha']],['rider_02','Kamran Haider',['zone_gulberg']],['rider_03','Usman Saeed',['zone_model_town']]];
for (const [id, name, z] of riderRows) await db.rider.update({ where: { id }, data: { name, payoutRatePaisa: 5500, zones: { set: z.map((id) => ({ id })) } } });
for (const [id, name, phone, active, z] of [['rider_04','Faisal Akbar','+923212220011',false,['zone_dha','zone_gulberg']],['rider_05','Sana Mir','+923212220012',true,['zone_dha']]])
  await db.rider.upsert({ where: { id }, create: { id, name, phone, active, payoutRatePaisa: 5500, slots: ['MORNING'], zones: { connect: z.map((id) => ({ id })) } }, update: { name, active } });
const riderOf = { zone_dha: ['rider_01','rider_05'], zone_gulberg: ['rider_02'], zone_model_town: ['rider_03'] };
const subs = await db.subscription.findMany({ include: { address: true, product: true, customer: true }, orderBy: { id: 'asc' } });
const ledger = async (walletId, amount, type, when, extra = {}) => {
  await db.$executeRawUnsafe(`INSERT INTO "LedgerEntry"(id,"walletId",amount,type,"refType","refId","createdBy","approvalId","idempotencyKey","createdAt") VALUES($1,$2,$3,$4::"LedgerType",$5,$6,$7,$8,$9,$10)`, randomUUID(), walletId, amount, type, extra.refType ?? null, extra.refId ?? null, extra.createdBy ?? null, extra.approvalId ?? null, extra.key ?? randomUUID(), when);
};
const clock = new Date(now + 5 * 3600000); const mins = clock.getUTCHours() * 60 + clock.getUTCMinutes();
const wal = new Map(customers.map((c) => [c.id, c.wallet?.id]));
for (const [i, s] of subs.entries()) {
  const created = at(kday(84 - (i * 3) % 84), '10:00');
  const started = 84 - (i * 3) % 84;
  const status = i % 10 === 6 ? 'PAUSED' : i % 15 === 11 ? 'CANCELLED' : 'ACTIVE';
  await db.subscription.update({ where: { id: s.id }, data: { createdAt: created, startDate: day(kday(started)), status, qtyPerDay: 1 + (i % 3) } });
  const base = { subscriptionId: s.id, qtyPerDay: 1 + (i % 3), slot: s.slot };
  await db.subscriptionChange.create({ data: { ...base, status: 'ACTIVE', source: 'APP', createdAt: created } });
  if (status !== 'ACTIVE') await db.subscriptionChange.create({ data: { ...base, status, source: i % 20 === 6 ? 'WALLET' : 'APP', createdAt: at(kday(Math.min(started, 6 + i % 24)), '18:00') } });
  if (i % 5 === 0) await db.subscriptionChange.createMany({ data: [{ ...base, status: 'PAUSED', source: 'APP', createdAt: at(kday(Math.min(started, 20 + i % 15)), '18:00') }, { ...base, status: 'ACTIVE', source: 'APP', createdAt: at(kday(Math.min(started, 12 + i % 5)), '18:00') }] });
  const riders = riderOf[s.address.zoneId];
  for (let d = Math.min(45, started); d >= 0; d -= 1) {
    if (status !== 'ACTIVE' && d < 6 + i % 24) break;
    const iso = kday(d), evening = s.slot === 'EVENING';
    const slotStart = evening ? 17 * 60 : 6 * 60;
    const minute = slotStart + (i * 4) % 170 + rnd(3);
    const done = d > 0 || minute < mins;
    const bad = d > 0 && rnd(60) === 0, late = rnd(22) === 0;
    const st = !done ? 'OUT' : bad ? 'FAILED' : 'DELIVERED';
    const t = late && d > 0 ? minute + 370 : minute;
    const when = new Date(at(iso, '00:00').getTime() + Math.min(t, 1430) * MIN);
    const qty = 1 + (i % 3);
    const row = await db.delivery.create({ data: { subscriptionId: s.id, date: day(iso), slot: s.slot, zoneId: s.address.zoneId, qty, status: st, unitPrice: st === 'DELIVERED' ? s.product.price : null, riderId: riders[i % riders.length], failureReason: bad ? 'GATE_LOCKED' : null } });
    if (st === 'OUT') continue;
    if (st === 'DELIVERED') await db.proofOfDelivery.create({ data: { deliveryId: row.id, type: 'PHOTO', createdAt: when } });
    if (st === 'DELIVERED' && rnd(5) === 0) await db.rating.create({ data: { deliveryId: row.id, customerId: s.customerId, stars: 4 + (rnd(4) ? 1 : 0), createdAt: when } });
    if (i % 4 !== 3 && st === 'DELIVERED' && wal.get(s.customerId)) await ledger(wal.get(s.customerId), -qty * s.product.price, 'DELIVERY_CHARGE', when, { refType: 'Delivery', refId: row.id, key: `delivery:${row.id}` });
  }
}
const gw = ['jazzcash', 'easypaisa', 'card']; const pre = { jazzcash: 'JC', easypaisa: 'EP', card: 'CD' }; let ref = 88119920;
for (const [i, c] of customers.entries()) {
  const w = wal.get(c.id); if (i % 4 === 3) continue;
  for (const d of [38, 24, 11, i % 3]) {
    const gateway = gw[(i + d) % 3]; const amount = [300000, 500000, 200000, 1000000][(i + d) % 4];
    const when = new Date(at(kday(d), '00:00').getTime() + Math.min(d === 0 ? Math.max(5, mins - 8 - i * 5) : 1430, 600 + i * 17) * MIN);
    const gatewayRef = `${pre[gateway]}-${ref++}`;
    await db.topUp.create({ data: { walletId: w, gateway, amount, status: 'CONFIRMED', gatewayRef, createdAt: when } });
    await ledger(w, amount, 'TOPUP', when, { key: `topup:${gatewayRef}` });
    if (d === 1 || d === 2) { if (gatewayRef.endsWith('3')) continue; await db.gatewaySettlement.create({ data: { gateway, gatewayRef, amount, fee: Math.round(amount * 0.015), matched: true, settledAt: at(kday(d), '00:00') } }); }
  }
}
for (const [k, i] of [[0, 1], [1, 5]]) await ledger(wal.get(customers[i].id), 300000, 'TOPUP', new Date(now - (90 + k * 60) * MIN), { key: `rider-cash:rider_0${k + 1}:demo${k}` });
for (const [i, amount] of [[7, 200000], [5, 500000]]) await db.topUp.create({ data: { walletId: wal.get(customers[i].id), gateway: 'jazzcash', amount, status: 'PENDING', createdAt: new Date(now - 20 * MIN) } });
await db.topUp.create({ data: { walletId: wal.get(customers[6].id), gateway: 'jazzcash', amount: 200000, status: 'PENDING', createdAt: at(kday(1), '21:00') } });
// promos
const promo = (code, kind, amount, x = {}) => db.promoCode.create({ data: { code, kind, amount, ...x } });
const fresh = await promo('FRESH200', 'FIXED', 20000, { minTopUp: 200000, totalLimit: 500, firstTopUpOnly: true });
const winter = await promo('WINTER10', 'PERCENT', 10, { maxCredit: 30000, perUserLimit: 3, endsAt: new Date('2026-12-31T18:59:00Z') });
await promo('DHA50', 'FIXED', 5000, { zoneIds: ['zone_dha'] });
const old = await promo('DIWALI', 'FIXED', 15000, { endsAt: new Date('2026-11-15T18:59:00Z') });
for (const [i, c] of customers.slice(0, 22).entries()) await db.promoRedemption.create({ data: { promoId: [fresh, winter, old][i % 3].id, customerId: c.id, createdAt: new Date(now - i * DAY) } });
await ledger(wal.get(customers[0].id), 30000, 'PROMO', new Date(now - 3 * DAY), { refType: 'TopUp', refId: 'x', key: 'promo:demo1' });
for (const [k, [a, b]] of [[0, 2], [4, 8], [1, 9], [10, 12]].entries()) {
  const r = await db.referral.create({ data: { code: `AK${1000 + k * 37}ZK`, referrerId: customers[a].id, refereeId: customers[b].id, rewardedAt: new Date(now - (k + 1) * DAY), createdAt: new Date(now - 20 * DAY) } });
  await ledger(wal.get(customers[a].id), 20000, 'REFERRAL', new Date(now - (k + 1) * DAY), { refType: 'Referral', refId: r.id, key: `referral:${r.id}:referrer` });
}
await db.loyaltyRule.create({ data: { name: '60 deliveries', everyN: 60, creditAmount: 10000 } });
for (const [key, value] of [['rewards.referralPaisa', 20000], ['rewards.cashbackPercent', 5]]) await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
const review = (i, kind, amount, reason, ago, status = 'PENDING', refId = 'x') => db.rewardReview.create({ data: { customerId: customers[i].id, kind, amount, reason, status, refType: 'x', refId, idempotencyKey: randomUUID(), createdAt: new Date(now - ago * DAY), decidedAt: status === 'PENDING' ? null : new Date(now - ago * DAY) } });
await review(8, 'REFERRAL', 25000, 'This device is already used by another customer', 0.1);
await review(9, 'CASHBACK', 15000, 'A refund followed a promo', 1);
await review(10, 'LOYALTY', 30000, 'Too many rewards in one day', 1.2);
for (let k = 0; k < 5; k += 1) await review(k, 'CASHBACK', 10000, 'Too many rewards in one day', 2 + k * 0.5, k < 3 ? 'APPROVED' : 'REJECTED');
// approvals
const appr = (kind, i, amount, reason, by, refund) => db.approval.create({ data: { kind, walletId: wal.get(customers[i].id), amount, reason, requestedBy: by, ...(refund ? { refunds: { create: { walletId: wal.get(customers[i].id), amount, reason } } } : {}) } });
await appr('REFUND', 4, 77000, 'Sour milk complaint', 'user_support_agent', true);
await appr('ADJUSTMENT', 1, 38500, 'Short delivery on 4 Dec', 'user_billing');
const third = await appr('REFUND', 9, 150000, 'Double top-up', 'user_super_admin', true);
await review(9, 'REFUND', 0, 'A refund followed a promo', 0.2, 'PENDING', third.id);
await review(8, 'TOPUP', 0, 'Several top-ups in one hour', 0.02);
for (const w of wal.values()) if (w) await db.$executeRawUnsafe(`UPDATE "Wallet" SET balance=COALESCE((SELECT sum(amount) FROM "LedgerEntry" WHERE "walletId"=$1),0) WHERE id=$1`, w);
await db.$executeRawUnsafe(`ALTER TABLE "LedgerEntry" ENABLE TRIGGER USER`);
// riders
const spots = { rider_01: [31.472, 74.41], rider_02: [31.515, 74.345], rider_05: [31.465, 74.40] };
for (const [k, id] of ['rider_01', 'rider_02', 'rider_05'].entries()) {
  const shift = await db.riderShift.create({ data: { riderId: id, startedAt: new Date(now - 3 * 3600000) } });
  await db.riderLocation.create({ data: { riderId: id, shiftId: shift.id, lat: spots[id][0], lng: spots[id][1], recordedAt: new Date(now - [20000, 35000, 9 * MIN][k]) } });
  await db.cashCollection.create({ data: { riderId: id, date: day(kday(0)), amount: [1240000, 985000, 300000][k] } });
}
const dev = (riderId, model, platform, x = {}) => db.riderDevice.create({ data: { riderId, deviceId: randomUUID().slice(0, 12), model, platform, ...x } });
await dev('rider_02', 'Infinix Hot 30', 'Android 13', { createdAt: new Date(now - 3 * 3600000) });
await dev('rider_03', 'Tecno Spark 10', 'Android 13', { createdAt: new Date(now - 1.2 * DAY) });
await dev('rider_01', 'Samsung A14', 'Android 14', { approved: true, approvedById: 'user_dispatcher', approvedAt: new Date(now - 30 * DAY), lastSeenAt: new Date(now - 2 * MIN) });
await dev('rider_04', 'Redmi 12', 'Android 14', { approvedById: 'user_dispatcher', approvedAt: new Date(now - 60 * DAY), revokedAt: new Date(now - 2 * DAY), lastSeenAt: new Date(now - 3 * DAY) });
await dev('rider_05', 'Samsung A05', 'Android 14', { approved: true, approvedById: 'user_super_admin', approvedAt: new Date(now - 12 * DAY), lastSeenAt: new Date(now - 15 * MIN) });
// catalog
for (const [id, reorderAt, inn, category] of [['product_1l', 400, 1180, 'MILK'], ['product_500ml', 200, 520, 'MILK'], ['product_yogurt', 80, 64, 'YOGURT'], ['product_butter', 40, 120, 'BUTTER_GHEE'], ['product_ghee', 10, 18, 'BUTTER_GHEE'], ['product_cream', 20, 0, 'OTHER']]) {
  await db.product.update({ where: { id }, data: { reorderAt, category } });
  if (inn) { const b = await db.inventoryBatch.create({ data: { date: day(kday(1)), productId: id, qtyIn: inn, source: 'Farm', expiry: day(kday(-5)) } }); await db.stockMovement.create({ data: { type: 'IN', productId: id, batchId: b.id, qty: inn, date: day(kday(1)) } }); }
}
for (const [i, pid, qty, price, d] of [[0, 'product_yogurt', 2, 32000, 0], [1, 'product_butter', 3, 45000, 2], [2, 'product_ghee', 1, 240000, 3], [4, 'product_cream', 4, 22000, 4]])
  await db.order.create({ data: { customerId: customers[i].id, walletId: wal.get(customers[i].id), date: day(kday(d)), status: 'FULFILLED', total: qty * price, createdAt: new Date(now - d * DAY - 3600000), lines: { create: { productId: pid, qty, unitPrice: price, amount: qty * price } } } });
await db.productPrice.create({ data: { productId: 'product_1l', price: 30000, effectiveFrom: day(kday(-4)), createdBy: 'user_super_admin' } });
// messages
for (const [name, body, language] of [['winback_v2', 'Assalam o Alaikum {{name}}, we miss you! {{message}}', 'EN'], ['winback_v2', 'السلام علیکم {{name}}، {{message}}', 'UR'], ['price_notice', 'Dear {{name}}, {{message}}', 'EN']])
  await db.messageTemplate.upsert({ where: { name_language: { name, language } }, create: { name, language, body, variables: ['name', 'message'], approved: true }, update: { body, approved: true } });
const seg = (name, rules) => db.segment.create({ data: { name, rule: { rules } } });
const s1 = await seg('Paused 3+ days', [{ field: 'status', value: 'PAUSED' }, { field: 'pausedDays', value: 3 }]);
const s2 = await seg('Low balance', [{ field: 'wallet', value: 50000 }]);
await seg('DHA morning', [{ field: 'zone', value: 'zone_dha' }, { field: 'slot', value: 'MORNING' }]);
await seg('No app yet', [{ field: 'app', value: 'NONE' }]);
await seg('Top customers', [{ field: 'spend', value: 1000000 }]);
for (const [name, kind, segmentId, n, readN, d] of [['Price notice · 14 Dec', 'MESSAGE', s2.id, 24, 20, 3], ['Referral push', 'REFERRAL', null, 18, 11, 8], ['Low balance nudge', 'MESSAGE', s2.id, 9, 8, 12]]) {
  const c = await db.campaign.create({ data: { name, kind, segmentId, body: 'x', status: 'SENT', sendAt: new Date(now - d * DAY), createdAt: new Date(now - d * DAY) } });
  await db.notification.createMany({ data: customers.slice(0, n).map((x, i) => ({ customerId: x.id, campaignId: c.id, channel: 'PUSH', event: 'CAMPAIGN', title: name, body: 'x', status: 'SENT', createdAt: new Date(now - d * DAY), readAt: i < readN ? new Date(now - d * DAY + 60000) : null })) });
}
for (const [i, c] of customers.entries()) {
  if (i % 2 === 0) await db.deviceToken.create({ data: { customerId: c.id, token: `demo-${i}`, platform: 'android', deviceId: `phone-${i}` } });
  if (i % 3 !== 1) await db.customerSession.create({ data: { customerId: c.id, tokenHash: randomUUID(), expiresAt: new Date(now + 20 * DAY), createdAt: new Date(now - (i + 1) * 40 * MIN) } });
}
for (const [i, kind, status, d] of [[5, 'DELETION', 'PENDING', 0.1], [11, 'EXPORT', 'PENDING', 1], [2, 'EXPORT', 'DONE', 9]]) await db.dataRequest.create({ data: { customerId: customers[i].id, kind, status, createdAt: new Date(now - d * DAY) } });
await db.ticket.create({ data: { customerId: customers[0].id, subject: 'Missed delivery', category: 'MISSED_DELIVERY', status: 'RESOLVED', createdAt: new Date(now - 5 * DAY) } });
const plan = await db.subscription.findFirst({ where: { customerId: customers[0].id, status: 'ACTIVE' } });
if (plan) await db.pause.create({ data: { subscriptionId: plan.id, fromDate: day(kday(-3)), toDate: day(kday(-6)), reason: 'open' } });
const lead = { area: 'Bahria Town', addressText: 'Sector C', status: 'OUT_OF_ZONE' };
for (let k = 0; k < 7; k += 1) await db.lead.upsert({ where: { phone: `+9230055500${10 + k}` }, create: { ...lead, phone: `+9230055500${10 + k}`, name: `Lead ${k + 1}`, lat: 31.367 + k * 0.002, lng: 74.184 + k * 0.002, flowToken: `demo-${k}` }, update: {} });
await db.zone.upsert({ where: { name: 'Bahria Town' }, create: { name: 'Bahria Town', active: false, slots: ['MORNING'], polygon: { type: 'Polygon', coordinates: [[[74.17, 31.355], [74.21, 31.355], [74.21, 31.39], [74.17, 31.39], [74.17, 31.355]]] } }, update: {} });
console.log('demo ready', await db.delivery.count(), await db.ledgerEntry.count());
await db.$disconnect();
