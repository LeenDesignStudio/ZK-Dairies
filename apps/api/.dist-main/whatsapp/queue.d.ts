import { type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { WhatsAppProvider } from '../providers/types.js';
import type { OutboundJob, OutboundJobs } from './outbound.js';
import { PrismaWhatsAppStore } from './store.js';
export declare const WHATSAPP_QUEUE = "whatsapp-outbound";
export declare const WHATSAPP_ATTEMPTS = 5;
export declare const WHATSAPP_LIMITER: {
    max: number;
    duration: number;
};
export declare function redisSupportsQueues(redisUrl: string): Promise<boolean>;
export declare class WhatsAppQueue implements OutboundJobs, OnModuleInit, OnModuleDestroy {
    private readonly whatsapp;
    private readonly store;
    private queue;
    private worker;
    private inline;
    constructor(whatsapp: WhatsAppProvider, store: PrismaWhatsAppStore);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): Promise<void>;
    enqueue(job: OutboundJob): Promise<void>;
    private deliverWithRetries;
    private deliver;
}
//# sourceMappingURL=queue.d.ts.map