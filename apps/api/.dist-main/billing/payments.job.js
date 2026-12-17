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
import { PaymentsService } from './payments.service.js';
const QUEUE = 'payment-reminders';
let PaymentsJob = class PaymentsJob {
    payments;
    prisma;
    queue = null;
    worker = null;
    constructor(payments, prisma) {
        this.payments = payments;
        this.prisma = prisma;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            console.info('Payment reminders: inline');
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Payment reminders: ${error.message}`));
        await this.reschedule();
        this.worker = new Worker(QUEUE, async () => {
            await this.payments.remind(businessDateIso(new Date()));
        }, { connection });
        this.worker.on('error', (error) => console.error(`Payment reminders worker: ${error.message}`));
        console.info('Payment reminders: bullmq');
    }
    /** Called at start and after the reminder hour is changed in settings. */
    async reschedule() {
        await this.queue?.upsertJobScheduler('daily', { pattern: `0 ${await this.hour()} * * *`, tz: 'Asia/Karachi' }, { name: 'run' });
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    async hour() {
        const row = await this.prisma.setting.findUnique({ where: { key: 'billing.reminderHour' } });
        return typeof row?.value === 'number' && row.value >= 0 && row.value <= 23 ? row.value : 9;
    }
};
PaymentsJob = __decorate([
    Injectable(),
    __param(0, Inject(PaymentsService)),
    __param(1, Inject(PrismaClient)),
    __metadata("design:paramtypes", [PaymentsService,
        PrismaClient])
], PaymentsJob);
export { PaymentsJob };
//# sourceMappingURL=payments.job.js.map