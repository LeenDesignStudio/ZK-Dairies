import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { t } from '@zk/i18n';
import { businessDateIso } from '@zk/shared';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { loadEnv } from '../env.js';
import { NotifyService } from '../notify/notify.service.js';
import { redisSupportsQueues } from '../whatsapp/queue.js';
import { asDay } from './rules.js';

const QUEUE = 'vacation-reminders';

/** "Remind me the day before I'm back." Runs at 18:00, before the evening cut-off. */
@Injectable()
export class ReminderJob implements OnModuleInit, OnModuleDestroy {
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(NotifyService) private readonly notify: NotifyService,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = loadEnv().REDIS_URL;
    if (!(await redisSupportsQueues(redisUrl))) {
      return;
    }
    const connection: ConnectionOptions = { url: redisUrl, maxRetriesPerRequest: null };
    this.queue = new Queue(QUEUE, { connection });
    this.queue.on('error', (error: Error) => console.error(`Vacation reminders: ${error.message}`));
    await this.queue.upsertJobScheduler('daily', { pattern: '0 18 * * *', tz: 'Asia/Karachi' }, { name: 'run' });
    this.worker = new Worker(QUEUE, () => this.run(), { connection });
    this.worker.on('error', (error: Error) => console.error(`Vacation reminders worker: ${error.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /** One message per customer, even when several plans come back together. A sent pause is not sent again. */
  async run(now = new Date()): Promise<{ sent: number }> {
    const ending = await this.prisma.pause.findMany({
      where: { remind: true, toDate: asDay(businessDateIso(now)) },
      include: { subscription: { include: { customer: { select: { id: true, language: true } } } } },
    });
    const told = new Set<string>();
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
}
