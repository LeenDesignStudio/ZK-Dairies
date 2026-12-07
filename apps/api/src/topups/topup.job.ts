import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { TopUpService } from './topup.service.js';

const QUEUE = 'payment-reconcile';

@Injectable()
export class TopUpJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(@Inject(TopUpService) private readonly topups: TopUpService) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      console.info('Payment reconcile: inline');
      try {
        await this.topups.reconcile();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'failed';
        console.error(`Payment reconcile: ${message}`);
      }
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Payment reconcile: ${error.message}`));
    await this.queue.upsertJobScheduler('pending-topups', { pattern: '*/15 * * * *', tz: 'Asia/Karachi' }, { name: 'reconcile' });
    this.worker = new Worker(QUEUE, async () => {
      await this.topups.reconcile();
    }, { connection });
    this.worker.on('error', (error: Error) => console.error(`Payment reconcile worker: ${error.message}`));
    console.info('Payment reconcile: bullmq');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
