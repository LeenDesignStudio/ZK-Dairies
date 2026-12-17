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
import { Queue, Worker } from 'bullmq';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { TopUpService } from './topup.service.js';
const QUEUE = 'payment-reconcile';
let TopUpJob = class TopUpJob {
    topups;
    queue = null;
    worker = null;
    constructor(topups) {
        this.topups = topups;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            console.info('Payment reconcile: inline');
            try {
                await this.topups.reconcile();
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'failed';
                console.error(`Payment reconcile: ${message}`);
            }
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Payment reconcile: ${error.message}`));
        await this.queue.upsertJobScheduler('pending-topups', { pattern: '*/15 * * * *', tz: 'Asia/Karachi' }, { name: 'reconcile' });
        this.worker = new Worker(QUEUE, async () => {
            await this.topups.reconcile();
        }, { connection });
        this.worker.on('error', (error) => console.error(`Payment reconcile worker: ${error.message}`));
        console.info('Payment reconcile: bullmq');
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
};
TopUpJob = __decorate([
    Injectable(),
    __param(0, Inject(TopUpService)),
    __metadata("design:paramtypes", [TopUpService])
], TopUpJob);
export { TopUpJob };
//# sourceMappingURL=topup.job.js.map