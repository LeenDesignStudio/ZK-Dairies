import { PrismaClient } from '@zk/db';
import { PaymentsService } from '../billing/payments.service.js';
import { DispatchService } from '../dispatch/dispatch.service.js';
import type { MaskProvider, PushProvider, SmsProvider, StorageProvider } from '../providers/types.js';
import { RiderAuthService } from '../rider-auth/rider-auth.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WhatsAppOutbound } from '../whatsapp/outbound.js';
/** Staff who can take the rider's cash at the end of a shift. */
export declare const CASH_RECEIVERS: readonly ["SUPER_ADMIN", "OPS_MANAGER", "DISPATCHER"];
export type CashResult = {
    id: string;
    receipt: string;
    at: string;
    balance: number | null;
    sent: ('WHATSAPP' | 'PUSH')[];
    repeated: boolean;
};
export declare class RunService {
    private readonly prisma;
    private readonly riders;
    private readonly dispatch;
    private readonly payments;
    private readonly wallets;
    private readonly storage;
    private readonly sms;
    private readonly push;
    private readonly mask;
    private readonly whatsapp;
    private readonly refreshSecret;
    constructor(prisma: PrismaClient, riders: RiderAuthService, dispatch: DispatchService, payments: PaymentsService, wallets: WalletService, storage: StorageProvider, sms: SmsProvider, push: PushProvider, mask: MaskProvider, whatsapp: WhatsAppOutbound);
    shift(header: string | undefined, body: unknown): Promise<{
        id: string;
        open: boolean;
    }>;
    confirmLoad(header: string | undefined, body: unknown): Promise<{
        id: string;
    }>;
    sendCode(header: string | undefined, id: string): Promise<{
        sent: true;
    }>;
    deliver(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    fail(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    /** Leave the stop open and move it to the end of the route. */
    later(header: string | undefined, id: string, body: unknown): Promise<{
        id: string;
        status: string;
    }>;
    retry(header: string | undefined, id: string): Promise<{
        id: string;
        status: string;
    }>;
    /** Cash for an invoice. The key stops a repeated send from being counted twice. */
    collect(header: string | undefined, body: unknown): Promise<CashResult>;
    topUp(header: string | undefined, body: unknown): Promise<CashResult>;
    call(header: string | undefined, id: string): Promise<{
        number: string;
    }>;
    point(header: string | undefined, body: unknown): Promise<{
        saved: boolean;
    }>;
    handover(header: string | undefined, body: unknown): Promise<{
        handed: number;
        variance: number;
    }>;
    /** An emergency also returns the dispatch number to dial, when one is set. */
    report(header: string | undefined, body: unknown): Promise<{
        id: string;
        phone: string | null;
    }>;
    private dispatchPhone;
    private canReceive;
    private reportShortage;
    /** Add-ons were paid for when they were ordered. They travel with one stop and are finished with it. */
    private fulfilAddons;
    private savePoint;
    private requireReady;
    private proofFile;
    /** `when` is the time on the phone, so a code typed without signal still counts after it has expired here. */
    private requireCode;
    private ownStop;
    private ownCustomer;
    private expectedCounts;
    private rider;
    /** Returns the channels that took the receipt. Outside the WhatsApp window only an approved template can go. */
    private receipt;
    private whatsappReceipt;
    private receiptTemplate;
}
//# sourceMappingURL=run.service.d.ts.map