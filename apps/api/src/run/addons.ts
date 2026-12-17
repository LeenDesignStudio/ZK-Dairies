import type { PrismaClient } from '@zk/db';

export type AddonLine = { orderId: string; deliveryId: string; productId: string; name: string; unit: string; qty: number };

type Stop = { id: string; routeId: string | null; slot: string; customerId: string; addressId: string };
type Order = { customerId: string; addressId: string | null };

/** One order goes with one stop: the earliest slot of that customer, at the order's address when it names one. */
export function stopForOrder<T extends Stop>(order: Order, stops: readonly T[]): T | null {
  const own = stops.filter(
    (stop) => stop.customerId === order.customerId && (order.addressId === null || stop.addressId === order.addressId),
  );
  const rank = (stop: T) => `${stop.slot === 'MORNING' ? 0 : 1}:${stop.id}`;
  return [...own].sort((a, b) => rank(a).localeCompare(rank(b)))[0] ?? null;
}

/** Paid add-on items that ride on these routes. */
export async function addonLines(prisma: PrismaClient, routeIds: readonly string[]): Promise<AddonLine[]> {
  const onRoutes = await prisma.delivery.findMany({
    where: { routeId: { in: [...routeIds] } },
    select: { date: true, subscription: { select: { customerId: true } } },
  });
  const date = onRoutes[0]?.date;
  if (!date) {
    return [];
  }
  const customers = [...new Set(onRoutes.map((row) => row.subscription.customerId))];
  const orders = await prisma.order.findMany({
    where: { date, customerId: { in: customers }, status: { in: ['CONFIRMED', 'FULFILLED'] } },
    include: { lines: { include: { product: true } } },
  });
  if (orders.length === 0) {
    return [];
  }
  const deliveries = await prisma.delivery.findMany({
    where: { date, routeId: { not: null }, subscription: { customerId: { in: customers } } },
    select: { id: true, routeId: true, slot: true, subscription: { select: { customerId: true, addressId: true } } },
  });
  const stops = deliveries.map((row) => ({ id: row.id, routeId: row.routeId, slot: row.slot, ...row.subscription }));
  return orders.flatMap((order) => {
    const stop = stopForOrder(order, stops);
    if (!stop?.routeId || !routeIds.includes(stop.routeId)) {
      return [];
    }
    return order.lines.map((line) => ({
      orderId: order.id,
      deliveryId: stop.id,
      productId: line.productId,
      name: line.product.name,
      unit: line.product.unit,
      qty: line.qty,
    }));
  });
}
