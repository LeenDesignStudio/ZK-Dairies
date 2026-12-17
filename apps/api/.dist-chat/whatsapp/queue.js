var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Inject, Injectable } from '@nestjs/common';
import { WHATSAPP } from '../providers/tokens.js';
import { Redis } from 'ioredis';
import { Queue, Worker } from 'bullmq';
import { loadEnv } from '../env.js';
import { PrismaWhatsAppStore } from './store.js';
export const WHATSAPP_QUEUE = 'whatsapp-outbound';
export const WHATSAPP_ATTEMPTS = 5;
export const WHATSAPP_LIMITER = { max: 20, duration: 1000 };
const jobOptions = {
    attempts: WHATSAPP_ATTEMPTS,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: 1000,
    removeOnFail: 1000,
};
export async function redisSupportsQueues(redisUrl) {
    const redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2_000,
        retryStrategy: () => null,
        enableReadyCheck: false,
        disableClientInfo: true,
        maintNotifications: 'disabled',
        lazyConnect: true,
    });
    redis.on('error', () => undefined);
    try {
        await redis.connect();
        const result = await redis.eval('return 1', 0);
        return result === 1;
    }
    catch {
        return false;
    }
    finally {
        redis.disconnect();
    }
}
let WhatsAppQueue = class WhatsAppQueue {
    whatsapp;
    store;
    queue = null;
    worker = null;
    inline = true;
    constructor(whatsapp, store) {
        this.whatsapp = whatsapp;
        this.store = store;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            this.inline = true;
            console.info('WhatsApp outbound queue: inline');
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(WHATSAPP_QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`WhatsApp queue: ${error.message}`));
        this.worker = new Worker(WHATSAPP_QUEUE, async (job) => this.deliver(job.data), {
            connection,
            concurrency: 4,
            limiter: WHATSAPP_LIMITER,
        });
        this.worker.on('error', (error) => console.error(`WhatsApp worker: ${error.message}`));
        this.worker.on('failed', (job, error) => {
            if (!job || job.attemptsMade < WHATSAPP_ATTEMPTS) {
                return;
            }
            console.error(`WhatsApp send failed: ${error.message}`);
            void this.store.markFailed(String(job.data.messageId));
        });
        this.inline = false;
        console.info('WhatsApp outbound queue: bullmq');
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    async enqueue(job) {
        if (this.inline || !this.queue) {
            await this.deliverWithRetries(job);
            return;
        }
        await this.queue.add('send', job, { ...jobOptions, jobId: job.messageId });
    }
    async deliverWithRetries(job) {
        let last;
        for (let attempt = 1; attempt <= WHATSAPP_ATTEMPTS; attempt += 1) {
            try {
                await this.deliver(job);
                return;
            }
            catch (error) {
                last = error;
            }
        }
        await this.store.markFailed(job.messageId);
        throw last instanceof Error ? last : new Error('WhatsApp send failed');
    }
    async deliver(job) {
        const status = await this.store.outboundStatus(job.messageId);
        if (status === 'SENT' || status === 'DELIVERED' || status === 'READ') {
            return;
        }
        const result = await this.whatsapp.send(job.payload);
        await this.store.markSent(job.messageId, result.id);
    }
};
WhatsAppQueue = __decorate([
    Injectable(),
    __param(0, Inject(WHATSAPP)),
    __param(1, Inject(PrismaWhatsAppStore)),
    __metadata("design:paramtypes", [Object, PrismaWhatsAppStore])
], WhatsAppQueue);
export { WhatsAppQueue };
//# sourceMappingURL=queue.js.map