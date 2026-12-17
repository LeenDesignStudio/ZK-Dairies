import type { MapsProvider } from '../providers/types.js';
import { type Voice } from './voice.js';
import { type ZoneShape } from './zone.js';
export type SlotName = 'MORNING' | 'EVENING';
export type ProductChoice = {
    id: string;
    name: string;
    unit: string;
    price: number;
    active: boolean;
};
export type RegistrationInput = {
    phone: string;
    token: string;
    name: string;
    address: string;
    area: string;
    lat?: string;
    lng?: string;
    productId: string;
    qtyPerDay: number;
    slot: SlotName;
    startDate: string;
    /** ISO weekdays, 1 is Monday. */
    days: number[];
    landmark?: string;
    instructions?: string;
    raw: Record<string, unknown>;
};
export type Subscribed = {
    outcome: 'subscribed';
    customerId: string;
    subscriptionId: string;
    zoneName: string;
    product: string;
    unit: string;
    qtyPerDay: number;
    slot: SlotName;
    startDate: string;
    days: number[];
    name: string;
    address: string;
    area: string;
};
export type RegistrationOutcome = Subscribed | {
    outcome: 'out_of_zone';
    leadId: string;
    name: string;
    area: string;
} | {
    outcome: 'duplicate';
} | {
    outcome: 'invalid';
    message: string;
};
export declare class DuplicateSubmission extends Error {
    constructor();
}
export interface RegistrationStore {
    zones(): Promise<ZoneShape[]>;
    products(): Promise<ProductChoice[]>;
    cutoff(slot: SlotName): Promise<string>;
    hasSubscription(phone: string): Promise<boolean>;
    submissionExists(token: string): Promise<boolean>;
    language(phone: string): Promise<'EN' | 'UR'>;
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
    noteSeen(input: {
        phone: string;
        token: string;
        raw: Record<string, unknown>;
    }): Promise<void>;
}
/** One line a rider can read: the house, the area when it is not already there, and the landmark. */
export declare function addressLine(input: Pick<RegistrationInput, 'address' | 'area' | 'landmark'>): string;
/** The first chosen weekday on or after the start date. */
export declare function firstDeliveryDay(startDate: string, days: readonly number[]): string;
export declare function completeRegistration(input: RegistrationInput, deps: {
    store: RegistrationStore;
    maps: MapsProvider;
    now: Date;
}): Promise<RegistrationOutcome>;
export declare function daysLabel(days: readonly number[], voice: Voice): string;
export declare function confirmationBody(outcome: Subscribed, voice: Voice): string;
//# sourceMappingURL=register.d.ts.map