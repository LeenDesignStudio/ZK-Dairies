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
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { businessDateIso } from '@zk/shared';
import { Queue, Worker } from 'bullmq';
import { loadEnv } from '../env.js';
import { NotifyService } from '../notify/notify.service.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { asDay } from './rules.js';
const QUEUE = 'vacation-reminders';
/** "Remind me the day before I'm back." Runs at 18:00, before the evening cut-off. */
let ReminderJob = class ReminderJob {
    prisma;
    notify;
    queue = null;
    worker = null;
    constructor(prisma, notify) {
        this.prisma = prisma;
        this.notify = notify;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Vacation reminders: ${error.message}`));
        await this.queue.upsertJobScheduler('daily', { pattern: '0 18 * * *', tz: 'Asia/Karachi' }, { name: 'run' });
        this.worker = new Worker(QUEUE, () => this.run(), { connection });
        this.worker.on('error', (error) => console.error(`Vacation reminders worker: ${error.message}`));
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
    /** One message per customer, even when several plans come back together. A sent pause is not sent again. */
    async run(now = new Date()) {
        const ending = await this.prisma.pause.findMany({
            where: { remind: true, toDate: asDay(businessDateIso(now)) },
            include: { subscription: { include: { customer: { select: { id: true, language: true } } } } },
        });
        const told = new Set();
        for (const pause of ending) {
            const customer = pause.subscription.customer;
            const claimed = await this.prisma.pause.updateMany({ where: { id: pause.id, remind: true }, data: { remind: false } });
            if (claimed.count === 0 || told.has(customer.id)) {
                continue;
            }
            told.add(customer.id);
            await this.notify.sendEvent({ customerId: customer.id, event: 'DELIVERY', detail: t(customer.language === 'UR' ? 'ur' : 'en', 'cust.vacation.backTomorrow'), now });
        }
        return { sent: told.size };
    }
};
ReminderJob = __decorate([
    Injectable(),
    __param(0, Inject(PrismaClient)),
    __param(1, Inject(NotifyService)),
    __metadata("design:paramtypes", [PrismaClient,
        NotifyService])
], ReminderJob);
export { ReminderJob };
//# sourceMappingURL=reminder.job.js.map