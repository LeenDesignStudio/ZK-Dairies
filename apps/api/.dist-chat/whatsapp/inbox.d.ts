import type { WhatsAppStore } from './store.js';
export declare function recordWebhook(store: WhatsAppStore, payload: unknown): Promise<{
    created: number;
    duplicates: number;
    createdIds: string[];
}>;
//# sourceMappingURL=inbox.d.ts.map