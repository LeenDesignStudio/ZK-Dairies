import { PrismaClient } from '@zk/db';
import { CustomerAuthService } from '../customer-auth/customer-auth.service.js';
import { WalletService } from '../wallet/wallet.service.js';
type PromoRow = {
    id: string;
    code: string;
    kind: 'PERCENT' | 'FIXED';
    amount: number;
    minTopUp: number;
    perUserLimit: number;
    totalLimit: number | null;
    firstTopUpOnly: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    active: boolean;
    maxCredit?: number | null;
    zoneIds?: string[];
};
export type PromoListRow = PromoRow & {
    used: number;
    zones: string[];
    ended: boolean;
};
export type HeldReward = {
    id: string;
    customerId: string;
    customer: string;
    kind: string;
    amount: number;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: Date;
};
export declare class RewardsService {
    private readonly prisma;
    private readonly wallets;
    private readonly customers;
    constructor(prisma: PrismaClient, wallets: WalletService, customers: CustomerAuthService);
    checkCode(customerId: string, code: string, amount: number): Promise<string>;
    onTopUp(topUpId: string): Promise<void>;
    onDelivery(deliveryId: string, customerId: string): Promise<void>;
    issue(header: string | undefined): Promise<{
        code: string;
    }>;
    claim(header: string | undefined, body: unknown): Promise<{
        status: 'LINKED';
    }>;
    createPromo(body: unknown): Promise<PromoRow>;
    listPromos(now?: Date): Promise<PromoListRow[]>;
    summary(now?: Date): Promise<{
        activeCodes: number;
        redeemedThisMonth: number;
        referralSignUps: number;
        flagged: number;
        held: {
            count: number;
            amount: number;
            releasedThisWeek: number;
            rejectedThisWeek: number;
        };
    }>;
    referrals(): Promise<{
        id: string;
        code: string;
        referrer: string;
        friend: string | null;
        joinedAt: Date | null;
        rewardedAt: Date | null;
    }[]>;
    setPromoActive(id: string, body: unknown): Promise<{
        id: string;
        active: boolean;
    }>;
    createRule(body: unknown): Promise<{
        id: string;
        name: string;
        everyN: number;
        creditAmount: number;
        active: boolean;
    }>;
    listRules(): Promise<{
        id: string;
        name: string;
        everyN: number;
        creditAmount: number;
        active: boolean;
    }[]>;
    setRuleActive(id: string, body: unknown): Promise<{
        id: string;
        active: boolean;
    }>;
    settings(): Promise<{
        cashbackPercent: number;
        referralPaisa: number;
        velocityPerDay: number;
    }>;
    updateSettings(body: unknown): Promise<{
        cashbackPercent: number;
        referralPaisa: number;
        velocityPerDay: number;
    }>;
    listReviews(): Promise<HeldReward[]>;
    decide(id: string, body: unknown, actorId: string): Promise<{
        status: 'PENDING' | 'APPROVED' | 'REJECTED';
    }>;
    private applyCashback;
    private applyPromo;
    private loyalty;
    private referralReward;
    private postReward;
    private fraudReason;
    private sharedDevice;
    private phoneReuse;
    private refundAfterPromo;
    private tooFast;
    private problem;
    private promoOnSharedDevice;
    private knownZones;
    private promoByCode;
    private walletOf;
    private paidDeliveries;
    private numberSetting;
    private writeSetting;
}
/** The credit for one top-up. A maximum credit caps it. */
export declare function promoCredit(promo: {
    kind: 'PERCENT' | 'FIXED';
    amount: number;
    maxCredit?: number | null;
}, topUp: number): number;
export {};
//# sourceMappingURL=rewards.service.d.ts.map