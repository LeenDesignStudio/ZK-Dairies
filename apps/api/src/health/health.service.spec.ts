import { PrismaClient } from '@zk/db';
import { describe, expect, it, vi } from 'vitest';
import { HealthService } from './health.service.js';
import type { RedisPing } from './health.types.js';

function service(options: {
  db?: () => Promise<unknown>;
  ping?: () => Promise<string>;
}): HealthService {
  const prisma = {
    $queryRaw: options.db ?? vi.fn().mockResolvedValue([{ '?column?': 1 }]),
  } as unknown as PrismaClient;
  const redis: RedisPing = {
    ping: options.ping ?? vi.fn().mockResolvedValue('PONG'),
  };
  return new HealthService(prisma, redis);
}

describe('HealthService', () => {
  it('reports ok when the database and redis both respond', async () => {
    await expect(service({}).check()).resolves.toEqual({
      status: 'ok',
      checks: { db: 'ok', redis: 'ok' },
    });
  });

  it('reports error when the database is unreachable', async () => {
    const report = await service({
      db: () => Promise.reject(new Error('connection refused')),
    }).check();
    expect(report.status).toBe('error');
    expect(report.checks.db).toBe('error');
    expect(report.checks.redis).toBe('ok');
  });

  it('reports error when redis does not answer PONG', async () => {
    const report = await service({
      ping: () => Promise.reject(new Error('connection refused')),
    }).check();
    expect(report).toMatchObject({ status: 'error', checks: { db: 'ok', redis: 'error' } });
  });
});
