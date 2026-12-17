type InvoiceRow = {
    id?: string;
    status: string;
    total: number;
    carried?: boolean;
};
type PaymentRow = {
    status: string;
    amount: number;
    invoiceId?: string | null;
};
/** Issued and paid invoices that have not been carried forward, minus confirmed payments on those invoices. */
export declare function balanceDue(invoices: readonly InvoiceRow[], payments: readonly PaymentRow[]): number;
/** Unpaid invoice balance becomes a negative opening entry. A zero or credit balance posts nothing. */
export declare function openingLedgerAmount(duePaisa: number): number | null;
export {};
//# sourceMappingURL=balance.d.ts.map