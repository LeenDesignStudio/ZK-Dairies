import { PrismaClient } from '@zk/db';
import type { PushProvider } from '../providers/types.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
export type WalletMovement = {
    customerId: string;
    amount: number;
    idempotencyKey: string;
    createdBy?: string;
    now?: Date;
};
export declare class WalletService {
    private readonly prisma;
    private readonly push;
    private readonly whatsapp;
    constructor(prisma: PrismaClient, push: PushProvider, whatsapp: WhatsAppOutbound);
    credit(input: WalletMovement): Promise<{
        id: string;
        balance: number;
    }>;
    /** A promo, referral, cashback, or loyalty credit. The same key posts one ledger row. */
    grant(input: {
        customerId: string;
        amount: number;
        type: 'PROMO' | 'REFERRAL' | 'CASHBACK' | 'LOYALTY';
        idempotencyKey: string;
        refType: string;
        refId: string;
        createdBy?: string;
        now?: Date;
    }): Promise<{
        id: string;
        balance: number;
    }>;
    adjust(input: WalletMovement & {
        approvalId: string;
    }): Promise<{
        id: string;
        balance: number;
    }>;
    refundToWallet(input: WalletMovement & {
        approvalId: string;
    }): Promise<{
        id: string;
        balance: number;
    }>;
    debit(input: WalletMovement): Promise<{
        id: string;
        balance: number;
    }>;
    reverse(entryId: string, idempotencyKey?: string, now?: Date): Promise<{
        id: string;
        balance: number;
    }>;
    applyDelivery(input: {
        deliveryId: string;
        customerId: string;
        zoneId: string;
        status: 'DELIVERED' | 'FAILED';
        reason: string | null;
        plannedQty: number;
        deliveredQty: number;
        unitPrice: number;
        now?: Date;
    }): Promise<void>;
    creditUndelivered(deliveryId: string, now?: Date): Promise<void>;
    confirmOrder(orderId: string, now?: Date): Promise<void>;
    holdDeposit(input: WalletMovement): Promise<void>;
    reviewAll(now?: Date): Promise<number>;
    private post;
    private postDrafts;
    /** Floor is taken from the locked row. post_ledger checks that same floor under the row lock. */
    private postLocked;
    private lock;
    private requireWallet;
    private zoneMinimum;
    private finish;
    private alertLow;
    private sendPush;
    private alertBody;
    private sendWhatsApp;
    private syncPause;
    private settingNumber;
}
//# sourceMappingURL=wallet.service.d.ts.map