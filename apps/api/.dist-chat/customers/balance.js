function openInvoice(row) {
    return (row.status === 'ISSUED' || row.status === 'PAID') && row.carried !== true;
}
/** Issued and paid invoices that have not been carried forward, minus confirmed payments on those invoices. */
export function balanceDue(invoices, payments) {
    const openIds = new Set(invoices.filter(openInvoice).map((row) => row.id).filter((id) => id !== undefined));
    const billed = invoices.filter(openInvoice).reduce((sum, row) => sum + row.total, 0);
    const paid = payments
        .filter((row) => row.status === 'CONFIRMED' && (row.invoiceId == null || row.invoiceId === undefined || openIds.has(row.invoiceId)))
        .reduce((sum, row) => sum + row.amount, 0);
    return billed - paid;
}
/** Unpaid invoice balance becomes a negative opening entry. A zero or credit balance posts nothing. */
export function openingLedgerAmount(duePaisa) {
    if (duePaisa <= 0) {
        return null;
    }
    return -duePaisa;
}
//# sourceMappingURL=balance.js.map