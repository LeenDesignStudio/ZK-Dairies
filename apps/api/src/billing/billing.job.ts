import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { PrismaClient } from '@zk/db';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { BillingService } from './billing.service.js';

const QUEUE = 'weekly-billing';

@Injectable()
export class BillingJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      console.info('Weekly billing: inline');
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Weekly billing: ${error.message}`));
    await this.reschedule();
    this.worker = new Worker(
      QUEUE,
      async () => {
        await this.billing.run(businessDateIso(new Date()));
      },
      { connection },
    );
    this.worker.on('error', (error: Error) => console.error(`Weekly billing worker: ${error.message}`));
    console.info('Weekly billing: bullmq');
  }

  /** Called at start and after the billing day or hour is changed in settings. */
  async reschedule(): Promise<void> {
    const weekday = await this.setting('billing.weekday', 1);
    const hour = await this.setting('billing.hour', 6);
    await this.queue?.upsertJobScheduler('weekly', { pattern: `0 ${hour} * * ${weekday}`, tz: 'Asia/Karachi' }, { name: 'run' });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  private async setting(key: string, fallback: number): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return typeof row?.value === 'number' ? row.value : fallback;
  }
}
