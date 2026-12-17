import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { businessDateIso } from '@zk/shared';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { PrismaClient } from '@zk/db';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { PaymentsService } from './payments.service.js';

const QUEUE = 'payment-reminders';

@Injectable()
export class PaymentsJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      console.info('Payment reminders: inline');
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Payment reminders: ${error.message}`));
    await this.reschedule();
    this.worker = new Worker(
      QUEUE,
      async () => {
        await this.payments.remind(businessDateIso(new Date()));
      },
      { connection },
    );
    this.worker.on('error', (error: Error) => console.error(`Payment reminders worker: ${error.message}`));
    console.info('Payment reminders: bullmq');
  }

  /** Called at start and after the reminder hour is changed in settings. */
  async reschedule(): Promise<void> {
    await this.queue?.upsertJobScheduler('daily', { pattern: `0 ${await this.hour()} * * *`, tz: 'Asia/Karachi' }, { name: 'run' });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  private async hour(): Promise<number> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'billing.reminderHour' } });
    return typeof row?.value === 'number' && row.value >= 0 && row.value <= 23 ? row.value : 9;
  }
}
