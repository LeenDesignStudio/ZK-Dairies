import { describe, expect, it } from 'vitest';
import { cashVariance, closeAllowed, closedDayEditable, needsExplanation, paysCash, stockGap } from './reconcile.js';
describe('daily reconciliation', () => {
    it('requires a reason and a note when the cash figures differ', () => {
        expect(cashVariance(112_000, 100_000)).toBe(-12_000);
        expect(needsExplanation(112_000, 112_000, 100_000)).toBe(true);
        expect(closeAllowed({ expected: 112_000, collected: 112_000, handed: 100_000, reason: '', note: '' })).toBe(false);
        expect(closeAllowed({ expected: 112_000, collected: 112_000, handed: 100_000, reason: 'Short', note: '' })).toBe(false);
        expect(closeAllowed({
            expected: 112_000,
            collected: 112_000,
            handed: 100_000,
            reason: 'Short',
            note: 'Rider kept PKR 120 for fuel',
        })).toBe(true);
    });
    it('also requires an explanation when the recorded collection differs from the expected cash', () => {
        expect(closeAllowed({ expected: 28_000, collected: 0, handed: 28_000, reason: '', note: '' })).toBe(false);
    });
    it('closes a matching day without a reason', () => {
        expect(closeAllowed({ expected: 28_000, collected: 28_000, handed: 28_000, reason: '', note: '' })).toBe(true);
    });
    it('keeps a closed day read-only except for an operations manager', () => {
        expect(closedDayEditable(['OPS_MANAGER'])).toBe(true);
        expect(closedDayEditable(['SUPER_ADMIN'])).toBe(false);
        expect(closedDayEditable(['BILLING'])).toBe(false);
        expect(closedDayEditable(['OPS_MANAGER', 'BILLING'])).toBe(true);
    });
    it('shows pouches that left the depot and did not come back as delivered or returned', () => {
        expect(stockGap(15, 1, 0)).toBe(14);
        expect(stockGap(15, 14, 1)).toBe(0);
        expect(paysCash(['CASH'])).toBe(true);
        expect(paysCash([])).toBe(true);
        expect(paysCash(['BANK_TRANSFER'])).toBe(false);
    });
});
