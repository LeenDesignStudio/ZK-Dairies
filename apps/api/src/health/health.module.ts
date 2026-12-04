import { Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { DatabaseModule } from '../database.module.js';
import { loadEnv } from '../env.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { REDIS } from './redis.js';

@Injectable()
class Connections implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: REDIS,
      useFactory: () => {
        const redis = new Redis(loadEnv().REDIS_URL, {
          maxRetriesPerRequest: 1,
          connectTimeout: 2_000,
          retryStrategy: () => null,
          enableReadyCheck: false,
          disableClientInfo: true,
          maintNotifications: 'disabled',
        });
        redis.on('error', () => undefined);
        return redis;
      },
    },
    Connections,
  ],
})
export class HealthModule {}
