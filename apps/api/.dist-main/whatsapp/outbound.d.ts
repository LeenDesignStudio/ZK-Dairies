import type { WhatsAppOutbound as OutboundPayload } from '../providers/types.js';
import type { WhatsAppStore } from './store.js';
export type OutboundJob = {
    messageId: string;
    payload: OutboundPayload;
};
export interface OutboundJobs {
    enqueue(job: OutboundJob): Promise<void>;
}
export declare const OUTBOUND_JOBS: unique symbol;
export declare class WhatsAppOutbound {
    private readonly store;
    private readonly jobs;
    constructor(store: WhatsAppStore, jobs: OutboundJobs);
    send(input: OutboundPayload, now?: Date): Promise<{
        messageId: string;
    }>;
}
//# sourceMappingURL=outbound.d.ts.map