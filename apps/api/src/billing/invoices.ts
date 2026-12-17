import { daysAfter } from './payments.js';

export const OVERDUE_DAYS = 7;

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
export function invoiceState(row: InvoiceFacts, today: string): InvoiceState {
  if (row.kind === 'CREDIT_NOTE') {
    return 'CREDIT';
  }
  if (row.total - row.paid <= 0) {
    return 'PAID';
  }
  if (row.carried) {
    return 'CARRIED';
  }
  if (row.pending) {
    return 'PENDING';
  }
  if (row.issuedOn !== null && daysAfter(row.issuedOn, today) >= OVERDUE_DAYS) {
    return 'OVERDUE';
  }
  return row.paid > 0 ? 'PART' : 'UNPAID';
}

export type InvoiceFilter = 'ALL' | 'UNPAID' | 'OVERDUE' | 'PAID';

export function matchesFilter(row: InvoiceFacts, filter: InvoiceFilter, today: string): boolean {
  const state = invoiceState(row, today);
  const open = state === 'UNPAID' || state === 'PART' || state === 'PENDING' || state === 'OVERDUE';
  if (filter === 'PAID') {
    return state === 'PAID';
  }
  if (filter === 'UNPAID') {
    return open;
  }
  if (filter === 'OVERDUE') {
    return open && row.issuedOn !== null && daysAfter(row.issuedOn, today) >= OVERDUE_DAYS;
  }
  return true;
}
