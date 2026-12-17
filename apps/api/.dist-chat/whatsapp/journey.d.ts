import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import type { InboundMessage } from './parse-webhook.js';
import { type RegistrationInput, type RegistrationOutcome, type RegistrationStore, type SlotName } from './register.js';
import { type SelfStore } from './self-service.js';
import { type Voice } from './voice.js';
type Point = {
    lat: string;
    lng: string;
};
/** The form token names the phone, the message, and a shared pin when there is one. */
export declare function flowToken(phone: string, messageId: string, pin?: Point): string;
export declare function phoneFromToken(token: string): string | null;
export declare function answersFrom(data: Record<string, unknown>, phone: string, token: string): RegistrationInput | null;
type Sender = (input: WhatsAppOutbound) => Promise<unknown>;
type JourneyDeps = {
    store: RegistrationStore;
    maps: MapsProvider;
    send: Sender;
    now: Date;
    flowId: string;
    self: SelfStore;
    /** Keep a payment picture and return where it is stored. */
    proof?: (message: InboundMessage) => Promise<string | null>;
};
export declare function notifyOutcome(outcome: RegistrationOutcome, phone: string, voice: Voice, send: Sender, channel: 'flow' | 'webhook'): Promise<void>;
export declare function handleNewMessages(messages: readonly InboundMessage[], deps: JourneyDeps): Promise<void>;
export declare function slotFrom(value: string): SlotName | null;
export {};
//# sourceMappingURL=journey.d.ts.map