import type { AuthUser } from '../auth/auth-user.js';
import { InventoryService } from './inventory.service.js';
export declare class InventoryController {
    private readonly inventory;
    constructor(inventory: InventoryService);
    board(date: string | undefined): Promise<{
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
    }>;
    receive(body: unknown): Promise<{
        id: string;
    }>;
    move(body: unknown): Promise<{
        id: string;
    }>;
    temperature(body: unknown, request: {
        user: AuthUser;
    }): Promise<{
        id: string;
        alert: boolean;
    }>;
}
//# sourceMappingURL=inventory.controller.d.ts.map