type InvoiceRow = { status: string; total: number };
type PaymentRow = { status: string; amount: number };

/** Issued and paid invoices, minus confirmed payments. Drafts and voids are not due. */
export function balanceDue(invoices: readonly InvoiceRow[], payments: readonly PaymentRow[]): number {
  const billed = invoices
    .filter((row) => row.status === 'ISSUED' || row.status === 'PAID')
    .reduce((sum, row) => sum + row.total, 0);
  const paid = payments.filter((row) => row.status === 'CONFIRMED').reduce((sum, row) => sum + row.amount, 0);
  return billed - paid;
}
