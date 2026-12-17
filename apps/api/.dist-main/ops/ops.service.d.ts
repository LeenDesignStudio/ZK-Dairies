import { PrismaClient } from '@zk/db';
import { WalletService } from '../wallet/wallet.service.js';
import type { MapsProvider } from '../providers/types.js';
export declare class OpsService {
    private readonly prisma;
    private readonly wallets;
    private readonly maps?;
    constructor(prisma: PrismaClient, wallets: WalletService, maps?: MapsProvider | undefined);
    searchWallets(query: string): Promise<{
        id: string;
        customerId: string;
        name: string;
        phone: string;
        balance: number;
        status: string;
    }[]>;
    wallet(id: string): Promise<{
        id: string;
        customerId: string;
        name: string;
        phone: string;
        balance: number;
        status: string;
        entries: {
            id: string;
            amount: number;
            type: string;
            createdBy: string | null;
            approvalId: string | null;
            at: string;
        }[];
        refunds: {
            id: string;
            amount: number;
            status: string;
            reason: string;
            dispute: boolean;
        }[];
        approvals: {
            id: string;
            kind: string;
            status: string;
            amount: number | null;
            reason: string;
            requestedBy: string;
            decidedBy: string | null;
        }[];
    }>;
    requestAdjustment(walletId: string, body: unknown, userId: string): Promise<{
        id: string;
        status: string;
    }>;
    requestRefund(walletId: string, body: unknown, userId: string): Promise<{
        id: string;
        status: string;
    }>;
    /** The note goes back in the answer, which is what the audit log keeps. */
    decide(id: string, body: unknown, userId: string): Promise<{
        id: string;
        status: string;
        note?: string;
    }>;
    mapInfo(): {
        attribution: string;
    };
    mapTile(z: number, x: number, y: number): Promise<{
        body: Uint8Array;
        contentType: string;
    }>;
    rider(id: string): Promise<{
        id: string;
        name: string;
        phone: string;
        active: boolean;
        payoutRatePaisa: number;
        devices: {
            id: string;
            deviceId: string;
            approved: boolean;
        }[];
        shifts: {
            id: string;
            startedAt: string;
            endedAt: string | null;
        }[];
        routes: {
            id: string;
            slot: string;
            stops: number;
        }[];
        payout: {
            expected: number;
            collected: number;
            handed: number;
            variance: number;
            closed: boolean;
        } | null;
        reports: {
            id: string;
            kind: string;
            body: string;
            at: string;
        }[];
    }>;
    reports(): Promise<{
        id: string;
        rider: string;
        kind: string;
        body: string;
        at: string;
    }[]>;
    private noteRefundPromo;
    private requireWallet;
}
//# sourceMappingURL=ops.service.d.ts.map