import { CustomerAuthService, type CustomerView } from './customer-auth.service.js';
type RequestIp = {
    ip?: string;
};
export declare class CustomerAuthController {
    private readonly auth;
    constructor(auth: CustomerAuthService);
    requestCode(body: unknown, req: RequestIp): Promise<{
        sent: true;
    }>;
    verify(body: unknown): Promise<import("./customer-auth.service.js").CustomerSessionResult | import("./customer-auth.service.js").SignUpResult>;
    refresh(body: unknown): Promise<import("./customer-auth.service.js").CustomerSessionResult>;
    profile(header?: string): Promise<CustomerView>;
    deleteAccount(header?: string): Promise<{
        id: string;
        status: 'PENDING';
    }>;
    exportAccount(header?: string): Promise<{
        id: string;
        status: 'PENDING';
    }>;
}
export {};
//# sourceMappingURL=customer-auth.controller.d.ts.map