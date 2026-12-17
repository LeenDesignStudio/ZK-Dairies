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
import { businessDateIso } from '@zk/shared';
import { Queue, Worker } from 'bullmq';
import { PrismaClient } from '@zk/db';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { BillingService } from './billing.service.js';
const QUEUE = 'weekly-billing';
let BillingJob = class BillingJob {
    billing;
    prisma;
    queue = null;
    worker = null;
    constructor(billing, prisma) {
        this.billing = billing;
        this.prisma = prisma;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            console.info('Weekly billing: inline');
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Weekly billing: ${error.message}`));
        await this.reschedule();
        this.worker = new Worker(QUEUE, async () => {
            await this.billing.run(businessDateIso(new Date()));
        }, { connection });
        this.worker.on('error', (error) => console.error(`Weekly billing worker: ${error.message}`));
        console.info('Weekly billing: bullmq');
    }
    /** Called at start and after the billing day or hour is changed in settings. */
    async reschedule() {
        const weekday = await this.setting('billing.weekday', 1);
        const hour = await this.setting('billing.hour', 6);
        await this.queue?.upsertJobScheduler('weekly', { pattern: `0 ${hour} * * ${weekday}`, tz: 'Asia/Karachi' }, { name: 'run' });
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    async setting(key, fallback) {
        const row = await this.prisma.setting.findUnique({ where: { key } });
        return typeof row?.value === 'number' ? row.value : fallback;
    }
};
BillingJob = __decorate([
    Injectable(),
    __param(0, Inject(BillingService)),
    __param(1, Inject(PrismaClient)),
    __metadata("design:paramtypes", [BillingService,
        PrismaClient])
], BillingJob);
export { BillingJob };
//# sourceMappingURL=billing.job.js.map