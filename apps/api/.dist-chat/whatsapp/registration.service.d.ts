import { PrismaClient } from '@zk/db';
import type { MapsProvider, StorageProvider } from '../providers/types.js';
import { WhatsAppOutbound } from './outbound.js';
import { PrismaRegistrationStore } from './register.store.js';
import { PrismaSelfStore } from './self-service.store.js';
export declare class RegistrationService {
    private readonly store;
    private readonly self;
    private readonly maps;
    private readonly outbound;
    private readonly prisma;
    private readonly storage;
    constructor(store: PrismaRegistrationStore, self: PrismaSelfStore, maps: MapsProvider, outbound: WhatsAppOutbound, prisma: PrismaClient, storage: StorageProvider);
    onInbound(payload: unknown, createdIds: readonly string[], now?: Date): Promise<void>;
}
//# sourceMappingURL=registration.service.d.ts.map