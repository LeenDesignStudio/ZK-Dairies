import type { PrismaClient } from '@zk/db';
export type LedgerSource = {
    id: string;
    walletId: string;
    amount: number;
    type: string;
    refType: string | null;
    refId: string | null;
    createdBy: string | null;
    idempotencyKey: string | null;
    createdAt: Date;
};
/** What an entry is, so the page can put it in words in either language. */
export type EntryKind = 'TOPUP_GATEWAY' | 'TOPUP_CASH' | 'TOPUP_BANK' | 'TOPUP' | 'DELIVERY' | 'ORDER' | 'ORDER_CANCELLED' | 'CREDIT_MISSED' | 'CREDIT_SHORT' | 'REFUND' | 'PROMO' | 'REFERRAL' | 'CASHBACK' | 'LOYALTY' | 'DEPOSIT' | 'ADJUSTMENT' | 'REVERSAL';
export type LedgerLine = {
    id: string;
    walletId: string;
    at: string;
    amount: number;
    kind: EntryKind;
    method: string | null;
    qty: number | null;
    unit: string | null;
    stop: number | null;
    detail: string | null;
    reference: string | null;
    by: {
        kind: 'GATEWAY' | 'SYSTEM' | 'RIDER' | 'STAFF';
        name: string | null;
    };
};
export declare function entryKind(entry: Pick<LedgerSource, 'type' | 'refType' | 'idempotencyKey'>): EntryKind;
/** A short code for a record that has no number of its own. */
export declare function shortCode(prefix: string, id: string): string;
/** The balance after each entry. `entries` are newest first and `balance` is the balance after the newest. */
export declare function runningBalances(entries: readonly {
    amount: number;
}[], balance: number): number[];
/** Look up everything the entries point at in one pass. */
export declare function ledgerLines(prisma: PrismaClient, entries: readonly LedgerSource[]): Promise<LedgerLine[]>;
//# sourceMappingURL=ledger-lines.d.ts.map