import { Prisma, PrismaClient } from '@zk/db';
import { ScheduleService } from '../schedule/schedule.service.js';
import { type ZoneShape } from '../whatsapp/zone.js';
type SlotName = 'MORNING' | 'EVENING';
export type NewAccount = {
    name: string;
    phone: string;
    language: 'EN' | 'UR';
    whatsappOptIn: boolean;
    label: string;
    address: string;
    lat: string;
    lng: string;
    instructions: string | null;
    zoneId: string;
    productId: string;
    qtyPerDay: number;
    slot: SlotName;
    startDate: string;
};
export type AddInput = Omit<NewAccount, 'zoneId' | 'lat' | 'lng' | 'label'> & {
    lat: number;
    lng: number;
};
export declare function zoneShape(zone: {
    id: string;
    name: string;
    active: boolean;
    slots: SlotName[];
    polygon: unknown;
}): ZoneShape;
/** One way to open a customer account, shared by Add customer, lead conversion, and the CSV import. */
export declare class AccountsService {
    private readonly prisma;
    private readonly schedule;
    constructor(prisma: PrismaClient, schedule: ScheduleService);
    earliest(now?: Date): Promise<Record<SlotName, string>>;
    options(now?: Date): Promise<{
        products: {
            id: string;
            label: string;
        }[];
        earliest: Record<SlotName, string>;
    }>;
    add(input: AddInput, now?: Date): Promise<{
        id: string;
    }>;
    save(tx: Prisma.TransactionClient, row: NewAccount, knownId?: string): Promise<string>;
}
export {};
//# sourceMappingURL=accounts.service.d.ts.map