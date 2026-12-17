import type { MapsProvider } from '../providers/types.js';
import { PrismaRegistrationStore } from './register.store.js';
import { WhatsAppOutbound } from './outbound.js';
export declare class FlowExchangeService {
    private readonly store;
    private readonly maps;
    private readonly outbound;
    constructor(store: PrismaRegistrationStore, maps: MapsProvider, outbound: WhatsAppOutbound);
    handle(body: unknown, now?: Date): Promise<string>;
}
//# sourceMappingURL=flow.service.d.ts.map