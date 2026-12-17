import { PrismaClient } from '@zk/db';
import type { MapsProvider, StorageProvider } from '../providers/types.js';
import { WalletService } from '../wallet/wallet.service.js';
import { type Plan } from './plan-change.js';
import type { Account, Arrival, SelfStore, TicketInput } from './self-service.js';
/** Where staff keep the account a customer transfers to. */
export declare const BANK_SETTING = "business.bankDetails";
export declare class PrismaSelfStore implements SelfStore {
    private readonly prisma;
    private readonly wallet;
    private readonly maps;
    private readonly storage;
    constructor(prisma: PrismaClient, wallet: WalletService, maps: MapsProvider, storage: StorageProvider);
    changeCutoff(): Promise<string>;
    account(phone: string): Promise<Account | null>;
    savePlan(before: Plan, after: Plan): Promise<void>;
    openTicket(input: TicketInput): Promise<{
        number: number;
        created: boolean;
    }>;
    saveCancelReason(planId: string, reason: string): Promise<void>;
    setHandoff(customerId: string): Promise<void>;
    handoff(phone: string): Promise<'BOT' | 'HUMAN'>;
    recent(phone: string, messageId: string): Promise<{
        lastOutbound: string | null;
        previousInbound: string | null;
    }>;
    /** A time is given only when this stop is next, because the estimate is a straight run to the door. */
    arrival(deliveryId: string, now: Date): Promise<Arrival | null>;
    invoiceLink(invoiceId: string): Promise<string | null>;
    attachProof(input: {
        customerId: string;
        invoiceId: string;
        amount: number;
        proofKey: string;
    }): Promise<void>;
    /** A signed address the customer can open, or null when files are not kept on a web store. */
    webLink(key: string): Promise<string | null>;
    private savePauses;
    private saveDayQuantities;
    private saveDeliveries;
    private missedByInvoice;
}
//# sourceMappingURL=self-service.store.d.ts.map