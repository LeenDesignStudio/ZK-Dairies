import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import { type RegistrationStore } from './register.js';
type Sender = (input: WhatsAppOutbound) => Promise<unknown>;
type FlowDeps = {
    store: RegistrationStore;
    maps: MapsProvider;
    send: Sender;
    now: Date;
};
/** Two screens: the address, then the plan. */
export declare function answerFlow(payload: unknown, deps: FlowDeps): Promise<unknown>;
export {};
//# sourceMappingURL=flow-exchange.d.ts.map