import { PrismaClient } from '@zk/db';
import { InventoryService } from '../inventory/inventory.service.js';
export type CatalogProduct = {
    id: string;
    name: string;
    unit: string;
    price: number;
    active: boolean;
    addon: boolean;
    category: string | null;
    inApp: boolean;
    reorderAt: number;
    onHand: number;
    stock: 'OK' | 'LOW' | 'OUT';
    soldThisWeek: number;
    nextPrice: {
        id: string;
        price: number;
        from: string;
    } | null;
};
export type CatalogRules = {
    changeCutoff: string;
    weekday: number;
    hour: number;
    reminderDays: number[];
};
export type ZoneRow = {
    id: string;
    name: string;
    active: boolean;
    slots: string[];
    minBalance: number;
    polygon: unknown;
    riders: number;
    riderIds: string[];
    customers: number;
    leads: number;
};
export declare class CatalogService {
    private readonly prisma;
    private readonly inventory;
    constructor(prisma: PrismaClient, inventory: InventoryService);
    products(now?: Date): Promise<{
        products: CatalogProduct[];
        rules: CatalogRules;
    }>;
    addProduct(body: unknown): Promise<{
        id: string;
    }>;
    editProduct(id: string, body: unknown): Promise<{
        id: string;
    }>;
    /** The nightly schedule job moves the price into place on the day. Earlier deliveries keep the old price. */
    schedulePrice(id: string, body: unknown, actorId: string, now?: Date): Promise<{
        id: string;
    }>;
    cancelPrice(id: string, priceId: string): Promise<{
        id: string;
    }>;
    receiveStock(id: string, body: unknown): Promise<{
        id: string;
    }>;
    zones(): Promise<ZoneRow[]>;
    /** Who is inside a shape that has not been saved yet. Corners are written as lat,lng;lat,lng. */
    inside(corners: string): Promise<{
        customers: number;
        leads: number;
    }>;
    addZone(body: unknown): Promise<{
        id: string;
    }>;
    editZone(id: string, body: unknown): Promise<{
        id: string;
    }>;
    /** Only a zone nobody has ever used can go. A used zone is switched off, so old deliveries keep their place. */
    deleteZone(id: string): Promise<{
        id: string;
    }>;
    private openLeads;
    private soldSince;
    private requireProduct;
    private requireZone;
    private savingZone;
}
export declare function stockLevel(onHand: number, reorderAt: number): 'OK' | 'LOW' | 'OUT';
//# sourceMappingURL=catalog.service.d.ts.map