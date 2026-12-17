import type { PrismaClient } from '@zk/db';
export type AddonLine = {
    orderId: string;
    deliveryId: string;
    productId: string;
    name: string;
    unit: string;
    qty: number;
};
type Stop = {
    id: string;
    routeId: string | null;
    slot: string;
    customerId: string;
    addressId: string;
};
type Order = {
    customerId: string;
    addressId: string | null;
};
/** One order goes with one stop: the earliest slot of that customer, at the order's address when it names one. */
export declare function stopForOrder<T extends Stop>(order: Order, stops: readonly T[]): T | null;
/** Paid add-on items that ride on these routes. */
export declare function addonLines(prisma: PrismaClient, routeIds: readonly string[]): Promise<AddonLine[]>;
export {};
//# sourceMappingURL=addons.d.ts.map