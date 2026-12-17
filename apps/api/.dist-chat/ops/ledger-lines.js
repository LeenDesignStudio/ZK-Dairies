const REWARDS = new Set(['PROMO', 'REFERRAL', 'CASHBACK', 'LOYALTY']);
export function entryKind(entry) {
    const key = entry.idempotencyKey ?? '';
    switch (entry.type) {
        case 'TOPUP':
            if (key.startsWith('rider-cash:')) {
                return 'TOPUP_CASH';
            }
            if (key.startsWith('topup:bank:')) {
                return 'TOPUP_BANK';
            }
            return key.startsWith('topup:') ? 'TOPUP_GATEWAY' : 'TOPUP';
        case 'DELIVERY_CHARGE':
            return 'DELIVERY';
        case 'ORDER_CHARGE':
            return 'ORDER';
        case 'CREDIT':
            return key.startsWith('delivery-short:') ? 'CREDIT_SHORT' : 'CREDIT_MISSED';
        case 'REVERSAL':
            return entry.refType === 'Order' ? 'ORDER_CANCELLED' : 'REVERSAL';
        case 'REFUND':
        case 'PROMO':
        case 'REFERRAL':
        case 'CASHBACK':
        case 'LOYALTY':
        case 'DEPOSIT':
            return entry.type;
        default:
            return 'ADJUSTMENT';
    }
}
/** A short code for a record that has no number of its own. */
export function shortCode(prefix, id) {
    return `${prefix}-${id.slice(-6).toUpperCase()}`;
}
/** The balance after each entry. `entries` are newest first and `balance` is the balance after the newest. */
export function runningBalances(entries, balance) {
    let after = balance;
    return entries.map((entry) => {
        const current = after;
        after -= entry.amount;
        return current;
    });
}
function idsOf(entries, refType) {
    return [...new Set(entries.flatMap((entry) => (entry.refType === refType && entry.refId ? [entry.refId] : [])))];
}
function cashRider(entry) {
    return entry.idempotencyKey?.startsWith('rider-cash:') ? (entry.idempotencyKey.split(':')[1] ?? null) : null;
}
/** Look up everything the entries point at in one pass. */
export async function ledgerLines(prisma, entries) {
    const gatewayRefs = entries.flatMap((entry) => (entry.idempotencyKey?.startsWith('topup:') ? [entry.idempotencyKey.slice('topup:'.length)] : []));
    const riderIds = entries.flatMap((entry) => cashRider(entry) ?? []);
    const staffIds = entries.flatMap((entry) => entry.createdBy ?? []);
    const [deliveries, orders, approvals, topUps, referrals, riders, staff] = await Promise.all([
        prisma.delivery.findMany({
            where: { id: { in: idsOf(entries, 'Delivery') } },
            select: { id: true, qty: true, stop: { select: { position: true } }, subscription: { select: { product: { select: { unit: true } } } } },
        }),
        prisma.order.findMany({ where: { id: { in: idsOf(entries, 'Order') } }, select: { id: true, number: true } }),
        prisma.approval.findMany({ where: { id: { in: idsOf(entries, 'approval') } }, select: { id: true, reason: true } }),
        prisma.topUp.findMany({ where: { gatewayRef: { in: gatewayRefs } }, select: { gatewayRef: true, gateway: true } }),
        prisma.referral.findMany({
            where: { id: { in: idsOf(entries, 'Referral') } },
            select: { id: true, code: true, referrer: { select: { name: true, wallet: { select: { id: true } } } }, referee: { select: { name: true } } },
        }),
        prisma.rider.findMany({ where: { id: { in: riderIds } }, select: { id: true, name: true } }),
        prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } }),
    ]);
    const find = (rows, id) => rows.find((row) => row.id === id);
    return entries.map((entry) => {
        const kind = entryKind(entry);
        const delivery = entry.refType === 'Delivery' ? find(deliveries, entry.refId) : undefined;
        const order = entry.refType === 'Order' ? find(orders, entry.refId) : undefined;
        const approval = entry.refType === 'approval' ? find(approvals, entry.refId) : undefined;
        const referral = entry.refType === 'Referral' ? find(referrals, entry.refId) : undefined;
        const gatewayRef = entry.idempotencyKey?.startsWith('topup:') ? entry.idempotencyKey.slice('topup:'.length) : null;
        const topUp = topUps.find((row) => row.gatewayRef === gatewayRef);
        const friend = referral?.referrer.wallet?.id === entry.walletId ? referral.referee?.name : referral?.referrer.name;
        return {
            id: entry.id,
            walletId: entry.walletId,
            at: entry.createdAt.toISOString(),
            amount: entry.amount,
            kind,
            method: topUp?.gateway ?? null,
            qty: delivery?.qty ?? null,
            unit: delivery?.subscription.product.unit ?? null,
            stop: kind === 'DELIVERY' ? (delivery?.stop?.position ?? null) : null,
            detail: approval?.reason ?? friend ?? null,
            reference: referenceOf(entry, { orderNumber: order?.number, referralCode: referral?.code, gatewayRef }),
            by: postedBy(entry, kind, find(riders, cashRider(entry))?.name ?? null, find(staff, entry.createdBy)?.name ?? null),
        };
    });
}
function referenceOf(entry, found) {
    if (found.gatewayRef) {
        return found.gatewayRef.startsWith('bank:') ? shortCode('BNK', found.gatewayRef) : found.gatewayRef;
    }
    if (found.orderNumber !== undefined) {
        return `ORD-${found.orderNumber}`;
    }
    if (found.referralCode) {
        return `REF-${found.referralCode}`;
    }
    if (!entry.refId) {
        return null;
    }
    if (entry.refType === 'Delivery') {
        return shortCode('DLV', entry.refId);
    }
    return shortCode(entry.refType === 'approval' ? 'APR' : 'REF', entry.refId);
}
function postedBy(entry, kind, rider, staff) {
    if (kind === 'TOPUP_CASH') {
        return { kind: 'RIDER', name: rider };
    }
    if (kind === 'TOPUP_GATEWAY') {
        return { kind: 'GATEWAY', name: null };
    }
    if (entry.createdBy && !REWARDS.has(entry.type)) {
        return { kind: 'STAFF', name: staff };
    }
    return { kind: 'SYSTEM', name: null };
}
//# sourceMappingURL=ledger-lines.js.map