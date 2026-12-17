import { PrismaClient } from '@zk/db';
import type { SmsProvider } from '../providers/types.js';
export declare const RIDER_CODE: unique symbol;
export type RiderView = {
    id: string;
    name: string;
    phone: string;
};
export type RiderSessionResult = {
    status: 'ACTIVE';
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
    rider: RiderView;
};
/** The token lets this phone ask again without a new code. It opens nothing until staff approve the phone. */
export type RiderVerifyResult = RiderSessionResult | {
    status: 'PENDING';
    pendingToken: string;
};
export type DeviceDetails = {
    model?: string;
    platform?: string;
};
export declare class RiderAuthService {
    private readonly prisma;
    private readonly sms;
    private readonly now;
    private readonly code;
    private readonly accessKey;
    private readonly refreshSecret;
    private readonly reviewer;
    private readonly probes;
    constructor(prisma: PrismaClient, sms: SmsProvider, now: () => Date, code: () => string);
    requestCode(rawPhone: string, ip: string): Promise<{
        sent: true;
    }>;
    verify(rawPhone: string, code: string, deviceId: string, details?: DeviceDetails): Promise<RiderVerifyResult>;
    /** A waiting phone asks whether staff have approved it. */
    checkDevice(pendingToken: string): Promise<RiderVerifyResult>;
    refresh(raw: string, deviceId?: string): Promise<RiderSessionResult>;
    approve(id: string, staffId?: string): Promise<{
        id: string;
        approved: true;
    }>;
    riderId(header: string | undefined): Promise<string>;
    /** Note that the phone is in use. A phone staff have revoked cannot renew its session. */
    private seenDevice;
    private signPending;
    private readPending;
    private issue;
    private issueRefresh;
    private signAccess;
    private hashRefresh;
    private sendDecision;
    private probeCount;
    private markProbe;
    private latestProbe;
}
//# sourceMappingURL=rider-auth.service.d.ts.map