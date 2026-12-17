import { PrismaClient } from '@zk/db';
import { type ProductChoice, type RegistrationInput, type RegistrationStore, type SlotName } from './register.js';
import type { ZoneShape } from './zone.js';
export declare class PrismaRegistrationStore implements RegistrationStore {
    private readonly prisma;
    constructor(prisma: PrismaClient);
    zones(): Promise<ZoneShape[]>;
    products(): Promise<ProductChoice[]>;
    cutoff(slot: SlotName): Promise<string>;
    hasSubscription(phone: string): Promise<boolean>;
    submissionExists(token: string): Promise<boolean>;
    language(phone: string): Promise<'EN' | 'UR'>;
    noteSeen(input: {
        phone: string;
        token: string;
        raw: Record<string, unknown>;
    }): Promise<void>;
    saveSubscribed(input: RegistrationInput & {
        zoneId: string;
        lat: string;
        lng: string;
        firstDay: string;
    }): Promise<{
        customerId: string;
        subscriptionId: string;
    }>;
    saveLead(input: RegistrationInput & {
        lat: string;
        lng: string;
        unit: string;
    }): Promise<{
        leadId: string;
    }>;
}
//# sourceMappingURL=register.store.d.ts.map