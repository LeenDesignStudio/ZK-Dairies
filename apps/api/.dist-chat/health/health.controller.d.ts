import { HealthService } from './health.service.js';
import type { HealthReport } from './health.types.js';
export declare class HealthController {
    private readonly health;
    constructor(health: HealthService);
    getHealth(): Promise<HealthReport>;
}
//# sourceMappingURL=health.controller.d.ts.map