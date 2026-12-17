import { PrismaClient } from '@zk/db';
import { type Passwords } from '../auth/passwords.js';
import { CustomerAuthService, type CustomerSessionResult } from '../customer-auth/customer-auth.service.js';
import type { MapsProvider, MaskProvider, StorageProvider } from '../providers/types.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { TopUpService } from '../topups/topup.service.js';
import { NotifyService } from '../notify/notify.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PlansService } from './plans.service.js';
type HomeStop = {
    id: string;
    subscriptionId: string;
    product: string;
    unit: string;
    slot: string;
    qty: number;
    status: string;
    address: string;
};
export declare class MeService {
    private readonly prisma;
    private readonly customers;
    private readonly passwords;
    private readonly wallets;
    private readonly topups;
    private readonly schedules;
    private readonly storage;
    private readonly plans;
    private readonly notify?;
    private readonly maps?;
    private readonly mask?;
    constructor(prisma: PrismaClient, customers: CustomerAuthService, passwords: Passwords, wallets: WalletService, topups: TopUpService, schedules: ScheduleService, storage: StorageProvider, plans: PlansService, notify?: NotifyService | undefined, maps?: MapsProvider | undefined, mask?: MaskProvider | undefined);
    home(header: string | undefined): Promise<{
        name: string;
        phone: string;
        language: 'EN' | 'UR';
        balance: number;
        autoTopUp: boolean;
        autoTopUpAmount: number | null;
        pinSet: boolean;
        unread: number;
        cutoff: {
            time: string;
            from: string;
        };
        today: HomeStop[];
        tomorrow: HomeStop[];
    }>;
    products(): Promise<{
        id: string;
        name: string;
        unit: string;
        price: number;
        addon: boolean;
        category: string;
        imageUrl: string | null;
    }[]>;
    check(body: unknown): Promise<{
        id: string;
        name: string;
        slots: string[];
    }>;
    addresses(header: string | undefined): Promise<{
        id: string;
        label: string;
        text: string;
        lat: string;
        lng: string;
        instructions: string;
        zone: string;
        slots: string[];
        isDefault: boolean;
        plans: number;
        paused: boolean;
    }[]>;
    addAddress(header: string | undefined, body: unknown): Promise<{
        id: string;
    }>;
    patchAddress(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
    }>;
    /** Addresses stay while anything points at them, because bills and the ledger refer to those deliveries. */
    removeAddress(header: string | undefined, id: string): Promise<{
        id: string;
    }>;
    addSubscription(header: string | undefined, body: unknown): Promise<{
        id: string;
    }>;
    /** Days past the cut-off keep the old plan. The planner holds them. */
    patchSubscription(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        from: string;
    }>;
    deliveries(header: string | undefined, from: string | undefined, to: string | undefined): Promise<{
        id: string;
        subscriptionId: string;
        date: string;
        slot: string;
        qty: number;
        status: string;
        product: string;
        unit: string;
        price: number;
    }[]>;
    delivery(header: string | undefined, id: string): Promise<{
        id: string;
        date: string;
        slot: string;
        qty: number;
        status: string;
        product: string;
        unit: string;
        riderName: string | null;
        deliveredAt: string | null;
        proof: {
            type: string;
            url: string | null;
        } | null;
        rating: {
            stars: number;
            comment: string;
            tags: string[];
        } | null;
        rider: {
            name: string;
            seenAt: string;
            lat: string;
            lng: string;
            etaSeconds: number | null;
        } | null;
        home: {
            lat: string;
            lng: string;
        };
        stopsAway: number | null;
        loadedAt: string | null;
    }>;
    /** A masked number the customer can dial to reach today's rider. Neither side sees the other's real number. */
    callRider(header: string | undefined, id: string): Promise<{
        number: string;
    }>;
    mapTile(header: string | undefined, z: number, x: number, y: number): Promise<{
        body: Uint8Array;
        contentType: string;
    }>;
    rate(header: string | undefined, id: string, body: unknown): Promise<{
        stars: number;
    }>;
    private tell;
    placeOrder(header: string | undefined, body: unknown): Promise<{
        id: string;
        number: number;
        total: number;
        status: string;
    }>;
    startTopUp(header: string | undefined, body: unknown): Promise<{
        id: string;
        url: string;
        status: 'PENDING';
    }>;
    startBank(header: string | undefined, body: unknown): Promise<{
        id: string;
        status: 'PENDING';
    }>;
    statement(header: string | undefined): Promise<string>;
    invoices(header: string | undefined): Promise<{
        id: string;
        number: number;
        from: string;
        to: string;
        total: number;
        status: string;
        kind: string;
    }[]>;
    family(header: string | undefined): Promise<{
        id: string;
        name: string;
        phone: string;
        relation: string;
        notify: boolean;
        canReceive: boolean;
    }[]>;
    addFamily(header: string | undefined, body: unknown): Promise<{
        id: string;
    }>;
    patchFamily(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
    }>;
    removeFamily(header: string | undefined, id: string): Promise<{
        id: string;
    }>;
    setPin(header: string | undefined, body: unknown): Promise<{
        pinSet: true;
    }>;
    /** Opens an account for a phone that passed the SMS code, and signs it in. The first plan is chosen next. */
    onboard(body: unknown): Promise<CustomerSessionResult>;
    private requirePin;
    private knownDay;
    private ownAddress;
    private ownSubscription;
    private product;
    private zoneAt;
    private zoneById;
    private requireSlot;
    private refresh;
}
export {};
//# sourceMappingURL=me.service.d.ts.map