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
import { HolidaysService } from './holidays.service.js';
const QUEUE = 'holiday-notices';
let HolidaysJob = class HolidaysJob {
    holidays;
    queue = null;
    worker = null;
    constructor(holidays) {
        this.holidays = holidays;
    }
    async onModuleInit() {
        const redisUrl = loadEnv().REDIS_URL;
        if (!(await redisSupportsQueues(redisUrl))) {
            console.info('Holiday notices: inline');
            return;
        }
        const connection = { url: redisUrl, maxRetriesPerRequest: null };
        this.queue = new Queue(QUEUE, { connection });
        this.queue.on('error', (error) => console.error(`Holiday notices: ${error.message}`));
        await this.queue.upsertJobScheduler('hourly', { pattern: '10 * * * *', tz: 'Asia/Karachi' }, { name: 'notify' });
        this.worker = new Worker(QUEUE, () => this.holidays.notifyDue(), { connection });
        this.worker.on('error', (error) => console.error(`Holiday notices worker: ${error.message}`));
        console.info('Holiday notices: bullmq');
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
};
HolidaysJob = __decorate([
    Injectable(),
    __param(0, Inject(HolidaysService)),
    __metadata("design:paramtypes", [HolidaysService])
], HolidaysJob);
export { HolidaysJob };
//# sourceMappingURL=holidays.job.js.map