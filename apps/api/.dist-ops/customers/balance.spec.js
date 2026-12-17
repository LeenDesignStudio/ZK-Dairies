import { describe, expect, it } from 'vitest';
import { balanceDue, openingLedgerAmount } from './balance.js';
describe('balance due', () => {
    it('counts issued invoices and confirmed payments only', () => {
        const due = balanceDue([
            { status: 'ISSUED', total: 28000 },
            { status: 'PAID', total: 15000 },
            { status: 'DRAFT', total: 9000 },
            { status: 'VOID', total: 4000 },
        ], [
            { status: 'CONFIRMED', amount: 15000 },
            { status: 'PENDING', amount: 28000 },
            { status: 'REJECTED', amount: 1000 },
        ]);
        expect(due).toBe(28000);
    });
    it('is zero when nothing has been issued', () => {
        expect(balanceDue([], [])).toBe(0);
    });
    it('turns an unpaid balance into one negative opening entry', () => {
        const due = balanceDue([
            { id: 'open', status: 'ISSUED', total: 28000 },
            { id: 'draft', status: 'DRAFT', total: 9000 },
        ], [{ status: 'CONFIRMED', amount: 3000, invoiceId: 'open' }]);
        expect(openingLedgerAmount(due)).toBe(-25000);
        expect(openingLedgerAmount(0)).toBeNull();
        expect(openingLedgerAmount(-500)).toBeNull();
    });
    it('ignores an invoice whose balance was carried onto a later one', () => {
        expect(balanceDue([
            { id: 'old', status: 'ISSUED', total: 28000, carried: true },
            { id: 'next', status: 'ISSUED', total: 33000 },
        ], [{ status: 'CONFIRMED', amount: 10000, invoiceId: 'old' }])).toBe(33000);
    });
});
