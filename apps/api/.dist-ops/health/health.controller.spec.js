import { Test } from '@nestjs/testing';
import { PrismaClient } from '@zk/db';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { REDIS } from './redis.js';
describe('GET /health', () => {
    let app;
    afterEach(async () => {
        await app?.close();
    });
    async function boot(dbFails) {
        const moduleRef = await Test.createTestingModule({
            controllers: [HealthController],
            providers: [
                HealthService,
                {
                    provide: PrismaClient,
                    useValue: {
                        $queryRaw: dbFails
                            ? vi.fn().mockRejectedValue(new Error('down'))
                            : vi.fn().mockResolvedValue([1]),
                    },
                },
                {
                    provide: REDIS,
                    useValue: { ping: vi.fn().mockResolvedValue('PONG') },
                },
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
        return app;
    }
    it('returns 200 when both checks pass', async () => {
        const running = await boot(false);
        const response = await request(running.getHttpServer()).get('/health');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            status: 'ok',
            checks: { db: 'ok', redis: 'ok' },
        });
    });
    it('returns 503 when a check fails', async () => {
        const running = await boot(true);
        const response = await request(running.getHttpServer()).get('/health');
        expect(response.status).toBe(503);
        expect(response.body.status).toBe('error');
        expect(response.body.checks.db).toBe('error');
    });
});
