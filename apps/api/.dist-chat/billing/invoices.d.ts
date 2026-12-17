export declare const OVERDUE_DAYS = 7;
export type InvoiceState = 'PAID' | 'PART' | 'PENDING' | 'OVERDUE' | 'UNPAID' | 'CARRIED' | 'CREDIT';
export type InvoiceFacts = {
    kind: string;
    total: number;
    paid: number;
    pending: boolean;
    carried: boolean;
    issuedOn: string | null;
};
/** One badge per invoice. A slip waiting for a check comes before overdue, because someone has to look at it. */
export declare function invoiceState(row: InvoiceFacts, today: string): InvoiceState;
export type InvoiceFilter = 'ALL' | 'UNPAID' | 'OVERDUE' | 'PAID';
export declare function matchesFilter(row: InvoiceFacts, filter: InvoiceFilter, today: string): boolean;
//# sourceMappingURL=invoices.d.ts.map