import { daysAfter } from './payments.js';
export const OVERDUE_DAYS = 7;
/** One badge per invoice. A slip waiting for a check comes before overdue, because someone has to look at it. */
export function invoiceState(row, today) {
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
export function matchesFilter(row, filter, today) {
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
//# sourceMappingURL=invoices.js.map