import type { AuthUser } from '../auth/auth-user.js';
import { ReconciliationService } from './reconciliation.service.js';
export declare class ReconciliationController {
    private readonly reconciliation;
    constructor(reconciliation: ReconciliationService);
    day(date: string | undefined): Promise<import("./reconciliation.service.js").DayRecon>;
    close(body: unknown, request: {
        user: AuthUser;
    }): Promise<import("./reconciliation.service.js").RiderRecon>;
    correct(id: string, body: unknown, request: {
        user: AuthUser;
    }): Promise<import("./reconciliation.service.js").RiderRecon>;
}
//# sourceMappingURL=reconciliation.controller.d.ts.map