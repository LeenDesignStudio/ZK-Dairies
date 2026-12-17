import type { AuthUser } from '../auth/auth-user.js';
import { RewardsService } from './rewards.service.js';
type StaffRequest = {
    user?: AuthUser;
};
export declare class RewardsController {
    private readonly rewards;
    constructor(rewards: RewardsService);
    issue(header: string | undefined): Promise<{
        code: string;
    }>;
    claim(header: string | undefined, body: unknown): Promise<{
        status: "LINKED";
    }>;
    createPromo(body: unknown): Promise<{
        id: string;
        code: string;
        kind: "PERCENT" | "FIXED";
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
    }>;
    listPromos(): Promise<import("./rewards.service.js").PromoListRow[]>;
    summary(): Promise<{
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
    setPromo(id: string, body: unknown): Promise<{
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
    setRule(id: string, body: unknown): Promise<{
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
    reviews(): Promise<import("./rewards.service.js").HeldReward[]>;
    decide(id: string, body: unknown, request: StaffRequest): Promise<{
        status: "PENDING" | "APPROVED" | "REJECTED";
    }>;
}
export {};
//# sourceMappingURL=rewards.controller.d.ts.map