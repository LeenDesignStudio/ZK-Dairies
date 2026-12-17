import type { AuthUser } from '../auth/auth-user.js';
import { PrivacyService, type CustomerExport, type FlaggedPayment, type PrivacyDecision, type PrivacyRequest, type SessionRow } from './privacy.service.js';
export declare class PrivacyController {
    private readonly privacy;
    constructor(privacy: PrivacyService);
    requests(): Promise<PrivacyRequest[]>;
    decide(id: string, body: unknown): Promise<PrivacyDecision>;
    download(id: string, request: {
        user?: AuthUser;
    }): Promise<CustomerExport>;
    flags(): Promise<FlaggedPayment[]>;
    sessions(): Promise<SessionRow[]>;
    revoke(id: string, body: unknown): Promise<{
        id: string;
    }>;
}
//# sourceMappingURL=privacy.controller.d.ts.map