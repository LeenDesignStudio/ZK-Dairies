import type { StorageProvider } from '../providers/types.js';
import type { InboundMessage } from './parse-webhook.js';
export type ProofRow = {
    id: string;
    mediaKey: string | null;
};
export type ProofStore = {
    find(providerMessageId: string): Promise<ProofRow | null>;
    save(id: string, mediaKey: string): Promise<void>;
};
/** Store a customer payment photo on the conversation message that carried it. */
export declare function attachInboundProof(message: InboundMessage, storage: Pick<StorageProvider, 'put'>, store: ProofStore): Promise<string | null>;
//# sourceMappingURL=proof.d.ts.map