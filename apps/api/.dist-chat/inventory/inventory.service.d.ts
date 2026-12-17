import { PrismaClient } from '@zk/db';
export declare function parseInventoryDate(value: string | undefined, now?: Date): string;
type InventoryBoard = {
    date: string;
    range: {
        min: number;
        max: number;
    };
    expiryDays: number;
    wasteWeek: number;
    products: {
        id: string;
        name: string;
        unit: string;
        received: number;
        loadOut: number;
        returned: number;
        waste: number;
        onHand: number;
        loadOutToday: number;
    }[];
    batches: {
        id: string;
        name: string;
        unit: string;
        qty: number;
        received: string;
        receivedAt: string | null;
        expiry: string;
        source: string;
        expired: boolean;
    }[];
    readings: {
        id: string;
        temperature: string;
        location: string;
        recordedAt: string;
        by: string;
        alert: boolean;
    }[];
    alerts: {
        id: string;
        temperature: string;
        location: string;
        recordedAt: string;
    }[];
    movements: {
        id: string;
        type: string;
        qty: number;
        at: string;
        batchId: string | null;
        product: string;
        unit: string;
    }[];
};
export declare class InventoryService {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    board(date: string): Promise<InventoryBoard>;
    receive(input: {
        date: string;
        productId: string;
        qty: number;
        expiry: string;
        source: string;
    }): Promise<{
        id: string;
    }>;
    move(input: {
        type: 'RETURN' | 'WASTE';
        productId: string;
        qty: number;
        date: string;
        batchId?: string;
    }): Promise<{
        id: string;
    }>;
    temperature(input: {
        temperature: string;
        location: string;
        recordedAt?: string;
        batchId?: string;
    }, userId: string): Promise<{
        id: string;
        alert: boolean;
    }>;
    private product;
}
export {};
//# sourceMappingURL=inventory.service.d.ts.map