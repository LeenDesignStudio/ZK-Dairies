import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { HolidaysService } from './holidays.service.js';

const QUEUE = 'holiday-notices';

@Injectable()
export class HolidaysJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(@Inject(HolidaysService) private readonly holidays: HolidaysService) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      console.info('Holiday notices: inline');
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Holiday notices: ${error.message}`));
    await this.queue.upsertJobScheduler('hourly', { pattern: '10 * * * *', tz: 'Asia/Karachi' }, { name: 'notify' });
    this.worker = new Worker(QUEUE, () => this.holidays.notifyDue(), { connection });
    this.worker.on('error', (error: Error) => console.error(`Holiday notices worker: ${error.message}`));
    console.info('Holiday notices: bullmq');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
