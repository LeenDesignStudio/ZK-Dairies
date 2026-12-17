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
import { WalletService } from '../wallet/wallet.service.js';
import { ScheduleService } from './schedule.service.js';
const QUEUE = 'delivery-schedule';
let ScheduleJob = class ScheduleJob {
    schedule;
    wallets;
    queue = null;
    worker = null;
    constructor(schedule, wallets) {
        this.schedule = schedule;
        this.wallets = wallets;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            console.info('Delivery schedule: inline');
            try {
                await this.schedule.generate();
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'failed';
                console.error(`Delivery schedule: ${message}`);
            }
            try {
                await this.wallets.reviewAll();
            }
            catch (error) {
                const message = error instanceof Error ? error.message : 'failed';
                console.error(`Wallet review: ${message}`);
            }
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Delivery schedule: ${error.message}`));
        await this.queue.upsertJobScheduler('nightly', { pattern: '15 0 * * *', tz: 'Asia/Karachi' }, { name: 'generate' });
        this.worker = new Worker(QUEUE, async () => {
            await this.schedule.generate();
            await this.wallets.reviewAll();
        }, { connection });
        this.worker.on('error', (error) => console.error(`Delivery schedule worker: ${error.message}`));
        console.info('Delivery schedule: bullmq');
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
};
ScheduleJob = __decorate([
    Injectable(),
    __param(0, Inject(ScheduleService)),
    __param(1, Inject(WalletService)),
    __metadata("design:paramtypes", [ScheduleService,
        WalletService])
], ScheduleJob);
export { ScheduleJob };
//# sourceMappingURL=schedule.job.js.map