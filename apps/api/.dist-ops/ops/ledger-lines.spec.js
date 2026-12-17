import { describe, expect, it } from 'vitest';
import { entryKind, runningBalances, shortCode } from './ledger-lines.js';
describe('ledger lines', () => {
    it('tells a gateway top-up from rider cash and a bank transfer', () => {
        const kind = (idempotencyKey) => entryKind({ type: 'TOPUP', refType: null, idempotencyKey });
        expect(kind('topup:JC-1')).toBe('TOPUP_GATEWAY');
        expect(kind('topup:bank:top_1')).toBe('TOPUP_BANK');
        expect(kind('rider-cash:rid_1:k')).toBe('TOPUP_CASH');
        expect(kind(null)).toBe('TOPUP');
    });
    it('labels a reversed order as a cancelled add-on', () => {
        expect(entryKind({ type: 'REVERSAL', refType: 'Order', idempotencyKey: 'order-cancel:ord_1' })).toBe('ORDER_CANCELLED');
        expect(entryKind({ type: 'REVERSAL', refType: null, idempotencyKey: 'x' })).toBe('REVERSAL');
    });
    it('separates a short delivery from a missed one', () => {
        expect(entryKind({ type: 'CREDIT', refType: 'Delivery', idempotencyKey: 'delivery-short:d1' })).toBe('CREDIT_SHORT');
        expect(entryKind({ type: 'CREDIT', refType: 'Delivery', idempotencyKey: 'delivery-credit:d1' })).toBe('CREDIT_MISSED');
    });
    it('works back from the balance, newest first', () => {
        expect(runningBalances([{ amount: 300_000 }, { amount: -77_000 }, { amount: 500_000 }], 723_000)).toEqual([723_000, 423_000, 500_000]);
        expect(shortCode('DLV', 'cm123abcdef')).toBe('DLV-ABCDEF');
    });
});
