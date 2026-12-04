import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { WhatsAppProvider } from '../providers/types.js';
import { WHATSAPP } from '../providers/tokens.js';
import { Redis } from 'ioredis';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { loadEnv } from '../env.js';
import type { OutboundJob, OutboundJobs } from './outbound.js';
import { PrismaWhatsAppStore } from './store.js';

export const WHATSAPP_QUEUE = 'whatsapp-outbound';
export const WHATSAPP_ATTEMPTS = 5;
export const WHATSAPP_LIMITER = { max: 20, duration: 1000 };

const jobOptions = {
  attempts: WHATSAPP_ATTEMPTS,
  backoff: { type: 'exponential' as const, delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 1000,
};

export async function redisSupportsQueues(redisUrl: string): Promise<boolean> {
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    retryStrategy: () => null,
    enableReadyCheck: false,
    disableClientInfo: true,
    maintNotifications: 'disabled',
    lazyConnect: true,
  });
  redis.on('error', () => undefined);
  try {
    await redis.connect();
    const result = await redis.eval('return 1', 0);
    return result === 1;
  } catch {
    return false;
  } finally {
    redis.disconnect();
  }
}

@Injectable()
export class WhatsAppQueue implements OutboundJobs, OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private inline = true;

  constructor(
    @Inject(WHATSAPP) private readonly whatsapp: WhatsAppProvider,
    @Inject(PrismaWhatsAppStore) private readonly store: PrismaWhatsAppStore,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      this.inline = true;
      console.info('WhatsApp outbound queue: inline');
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(WHATSAPP_QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`WhatsApp queue: ${error.message}`));
    this.worker = new Worker(WHATSAPP_QUEUE, async (job) => this.deliver(job.data as OutboundJob), {
      connection,
      concurrency: 4,
      limiter: WHATSAPP_LIMITER,
    });
    this.worker.on('error', (error: Error) => console.error(`WhatsApp worker: ${error.message}`));
    this.worker.on('failed', (job, error) => {
      if (!job || job.attemptsMade < WHATSAPP_ATTEMPTS) {
        return;
      }
      console.error(`WhatsApp send failed: ${error.message}`);
      void this.store.markFailed(String(job.data.messageId));
    });
    this.inline = false;
    console.info('WhatsApp outbound queue: bullmq');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  async enqueue(job: OutboundJob): Promise<void> {
    if (this.inline || !this.queue) {
      await this.deliverWithRetries(job);
      return;
    }
    await this.queue.add('send', job, { ...jobOptions, jobId: job.messageId });
  }

  private async deliverWithRetries(job: OutboundJob): Promise<void> {
    let last: unknown;
    for (let attempt = 1; attempt <= WHATSAPP_ATTEMPTS; attempt += 1) {
      try {
        await this.deliver(job);
        return;
      } catch (error) {
        last = error;
      }
    }
    await this.store.markFailed(job.messageId);
    throw last instanceof Error ? last : new Error('WhatsApp send failed');
  }

  private async deliver(job: OutboundJob): Promise<void> {
    const status = await this.store.outboundStatus(job.messageId);
    if (status === 'SENT' || status === 'DELIVERED' || status === 'READ') {
      return;
    }
    const result = await this.whatsapp.send(job.payload);
    await this.store.markSent(job.messageId, result.id);
  }
}
