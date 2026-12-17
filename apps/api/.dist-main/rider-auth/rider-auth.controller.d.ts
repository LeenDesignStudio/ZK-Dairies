import type { AuthUser } from '../auth/auth-user.js';
import { RiderAuthService } from './rider-auth.service.js';
type StaffRequest = {
    user: AuthUser;
};
type RequestIp = {
    ip?: string;
};
export declare class RiderAuthController {
    private readonly auth;
    constructor(auth: RiderAuthService);
    requestCode(body: unknown, req: RequestIp): Promise<{
        sent: true;
    }>;
    verify(body: unknown): Promise<import("./rider-auth.service.js").RiderVerifyResult>;
    checkDevice(body: unknown): Promise<import("./rider-auth.service.js").RiderVerifyResult>;
    refresh(body: unknown): Promise<import("./rider-auth.service.js").RiderSessionResult>;
    approve(id: string, request: StaffRequest): Promise<{
        id: string;
        approved: true;
    }>;
}
export {};
//# sourceMappingURL=rider-auth.controller.d.ts.map