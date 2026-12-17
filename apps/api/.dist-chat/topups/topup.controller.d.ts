import type { AuthUser } from '../auth/auth-user.js';
import { TopUpService } from './topup.service.js';
type StaffRequest = {
    user?: AuthUser;
};
export declare class TopUpController {
    private readonly topups;
    constructor(topups: TopUpService);
    start(header: string | undefined, body: unknown): Promise<{
        id: string;
        url: string;
        status: "PENDING";
    }>;
    bank(header: string | undefined, body: unknown): Promise<{
        id: string;
        status: "PENDING";
    }>;
    review(id: string, body: unknown, request: StaffRequest): Promise<{
        status: string;
    }>;
}
export declare class PaymentWebhookController {
    private readonly topups;
    constructor(topups: TopUpService);
    callback(gateway: string, body: unknown): Promise<{
        status: string;
    }>;
}
export {};
//# sourceMappingURL=topup.controller.d.ts.map