import { PrismaClient } from '@zk/db';
import type { MapsProvider, StorageProvider, WhatsAppProvider } from '../providers/types.js';
import { NotifyService } from '../notify/notify.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { WalletService } from '../wallet/wallet.service.js';
type SlotName = 'MORNING' | 'EVENING';
type BoardCard = {
    id: string;
    zoneId: string;
    customer: string;
    address: string;
    qty: number;
    unit: string;
    product: string;
    status: string;
    riderId: string | null;
};
type Board = {
    date: string;
    slot: SlotName;
    totals: {
        productId: string;
        name: string;
        unit: string;
        qty: number;
    }[];
    zones: {
        id: string;
        name: string;
        unassigned: BoardCard[];
        riders: {
            id: string;
            name: string;
            phone: string;
            pouches: number;
            deliveries: BoardCard[];
        }[];
    }[];
    routes: {
        id: string;
        riderName: string;
        totalQty: number;
        stops: {
            id: string;
            position: number;
            customer: string;
            address: string;
            qty: number;
            unit: string;
            status: string;
            reason: string | null;
        }[];
    }[];
};
export declare class DispatchService {
    private readonly prisma;
    private readonly maps;
    private readonly storage;
    private readonly whatsapp;
    private readonly wallet;
    private readonly rewards;
    private readonly notify?;
    constructor(prisma: PrismaClient, maps: MapsProvider, storage: StorageProvider, whatsapp: WhatsAppProvider, wallet: WalletService, rewards: RewardsService, notify?: NotifyService | undefined);
    board(date: string, slot: SlotName): Promise<Board>;
    auto(date: string, slot: SlotName): Promise<{
        assigned: number;
    }>;
    build(date: string, slot: SlotName): Promise<{
        routes: number;
        stops: number;
    }>;
    markStop(stopId: string, status: 'DELIVERED' | 'FAILED', reason: string | null, deliveredQty: number | null): Promise<{
        id: string;
        status: string;
    }>;
    private tell;
    private noteReward;
    pdf(routeId: string): Promise<Uint8Array>;
    private depot;
    private buildRider;
}
export declare function todayIso(now?: Date): string;
export declare function parseDate(value: string | undefined, now?: Date): string;
export {};
//# sourceMappingURL=dispatch.service.d.ts.map