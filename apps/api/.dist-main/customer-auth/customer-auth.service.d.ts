import { PrismaClient } from '@zk/db';
import type { SmsProvider } from '../providers/types.js';
export type SubscriptionLine = {
    id: string;
    product: string;
    unit: string;
    qtyPerDay: number;
    slot: string;
    status: string;
};
export type CustomerView = {
    id: string;
    name: string;
    phone: string;
    language: 'EN' | 'UR';
    subscriptions: SubscriptionLine[];
};
export type CustomerSessionResult = {
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
    customer: CustomerView;
};
/** A new number that proved it owns the phone. The token is the only way to open an account. */
export type SignUpResult = {
    signUpToken: string;
    phone: string;
};
export declare const OTP_CODE: unique symbol;
export declare class CustomerAuthService {
    private readonly prisma;
    private readonly sms;
    private readonly now;
    private readonly code;
    private readonly accessKey;
    private readonly refreshSecret;
    private readonly reviewer;
    private readonly probes;
    constructor(prisma: PrismaClient, sms: SmsProvider, now: () => Date, code: () => string);
    requestCode(rawPhone: string, ip: string, signUp?: boolean): Promise<{
        sent: true;
    }>;
    verify(rawPhone: string, code: string): Promise<CustomerSessionResult>;
    verifyOrSignUp(rawPhone: string, code: string): Promise<CustomerSessionResult | SignUpResult>;
    /** The phone a sign-up token was issued for. */
    signUpPhone(token: string): Promise<string>;
    /** Sign in an account that was just opened with a verified phone. */
    open(customerId: string): Promise<CustomerSessionResult>;
    refresh(raw: string): Promise<CustomerSessionResult>;
    customerId(header: string | undefined): Promise<string>;
    profile(header: string | undefined): Promise<CustomerView>;
    requestDeletion(header: string | undefined): Promise<{
        id: string;
        status: 'PENDING';
    }>;
    requestExport(header: string | undefined): Promise<{
        id: string;
        status: 'PENDING';
    }>;
    private requestData;
    private sendDecision;
    private probeCount;
    private markProbe;
    private latestProbe;
    private issue;
    private issueRefresh;
    private signUpToken;
    private signAccess;
    private requireCustomer;
    private hashRefresh;
    private sendError;
}
//# sourceMappingURL=customer-auth.service.d.ts.map