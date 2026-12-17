import { PrismaClient } from '@zk/db';
import type { HealthReport, RedisPing } from './health.types.js';
export declare class HealthService {
    private readonly prisma;
    private readonly redis;
    constructor(prisma: PrismaClient, redis: RedisPing);
    check(): Promise<HealthReport>;
    private checkDb;
    private checkRedis;
}
//# sourceMappingURL=health.service.d.ts.map