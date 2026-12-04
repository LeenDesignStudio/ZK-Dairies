import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import type { HealthReport, RedisPing } from './health.types.js';
import { REDIS } from './redis.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: RedisPing,
  ) {}

  async check(): Promise<HealthReport> {
    const [db, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);
    const status = db === 'ok' && redis === 'ok' ? 'ok' : 'error';
    return { status, checks: { db, redis } };
  }

  private async checkDb(): Promise<'ok' | 'error'> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'ok';
    } catch {
      return 'error';
    }
  }

  private async checkRedis(): Promise<'ok' | 'error'> {
    try {
      const result = await this.redis.ping();
      return result === 'PONG' ? 'ok' : 'error';
    } catch {
      return 'error';
    }
  }
}
