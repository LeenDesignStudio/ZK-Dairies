import { PrismaClient } from '@zk/db';
import type { StorageProvider } from '../providers/types.js';
import { PaymentGatewaySet } from '../providers/payment-gateway.js';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { NotifyService } from '../notify/notify.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { WalletService } from '../wallet/wallet.service.js';
export declare class TopUpService {
    private readonly prisma;
    private readonly wallets;
    private readonly payments;
    private readonly storage;
    private readonly customers;
    private readonly rewards?;
    private readonly notify?;
    constructor(prisma: PrismaClient, wallets: WalletService, payments: PaymentGatewaySet, storage: StorageProvider, customers: CustomerAuthService, rewards?: RewardsService | undefined, notify?: NotifyService | undefined);
    start(header: string | undefined, body: unknown): Promise<{
        id: string;
        url: string;
        status: 'PENDING';
    }>;
    startBank(header: string | undefined, body: unknown): Promise<{
        id: string;
        status: 'PENDING';
    }>;
    callback(gateway: string, body: unknown): Promise<{
        status: string;
    }>;
    /** Ask the gateway about one top-up now, instead of waiting for its callback. */
    refresh(id: string): Promise<{
        status: string;
    }>;
    review(id: string, decision: unknown, actorId: string): Promise<{
        status: string;
    }>;
    reconcile(now?: Date): Promise<{
        confirmed: number;
        expired: number;
    }>;
    private settle;
    private promoFor;
    private reward;
    private credit;
    private noteVelocity;
    private walletOf;
}
//# sourceMappingURL=topup.service.d.ts.map