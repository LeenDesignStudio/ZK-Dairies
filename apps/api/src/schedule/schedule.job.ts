import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { loadEnv } from '../env.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { WalletService } from '../wallet/wallet.service.js';
import { ScheduleService } from './schedule.service.js';

const QUEUE = 'delivery-schedule';

@Injectable()
export class ScheduleJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(ScheduleService) private readonly schedule: ScheduleService,
    @Inject(WalletService) private readonly wallets: WalletService,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      console.info('Delivery schedule: inline');
      try {
        await this.schedule.generate();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'failed';
        console.error(`Delivery schedule: ${message}`);
      }
      try {
        await this.wallets.reviewAll();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'failed';
        console.error(`Wallet review: ${message}`);
      }
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Delivery schedule: ${error.message}`));
    await this.queue.upsertJobScheduler('nightly', { pattern: '15 0 * * *', tz: 'Asia/Karachi' }, { name: 'generate' });
    this.worker = new Worker(
      QUEUE,
      async () => {
        await this.schedule.generate();
        await this.wallets.reviewAll();
      },
      { connection },
    );
    this.worker.on('error', (error: Error) => console.error(`Delivery schedule worker: ${error.message}`));
    console.info('Delivery schedule: bullmq');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
