import { describe, expect, it } from 'vitest';
import { balanceDue } from '../customers/balance.js';
import { allocate, allocationTargets, dueReminderOffsets, reminderDayList, statementDue, weekStart } from './payments.js';
describe('payment allocation', () => {
    it('keeps oldest-first unless one invoice is chosen', () => {
        const rows = [{ id: 'old' }, { id: 'new' }];
        expect(allocationTargets(rows, undefined)?.map((row) => row.id)).toEqual(['old', 'new']);
        expect(allocationTargets(rows, 'new')?.map((row) => row.id)).toEqual(['new']);
        expect(allocationTargets(rows, 'missing')).toBeNull();
    });
    it('fills the oldest invoice before the next one', () => {
        expect(allocate(40_000, [
            { id: 'old', remaining: 15_000 },
            { id: 'new', remaining: 50_000 },
        ])).toEqual({
            slices: [
                { invoiceId: 'old', amount: 15_000 },
                { invoiceId: 'new', amount: 25_000 },
            ],
            unallocated: 0,
        });
    });
    it('leaves the right balance after a partial payment', () => {
        const first = allocate(50_000, [{ id: 'week', remaining: 114_000 }]);
        expect(first).toEqual({ slices: [{ invoiceId: 'week', amount: 50_000 }], unallocated: 0 });
        expect(balanceDue([
            { id: 'week', status: 'ISSUED', total: 114_000 },
            { id: 'note', status: 'ISSUED', total: -1_000 },
        ], [{ status: 'CONFIRMED', amount: 50_000, invoiceId: 'week' }])).toBe(63_000);
    });
    it('keeps money that is more than the open invoices', () => {
        expect(allocate(20_000, [{ id: 'week', remaining: 8_000 }])).toEqual({
            slices: [{ invoiceId: 'week', amount: 8_000 }],
            unallocated: 12_000,
        });
    });
});
describe('reminder scheduling', () => {
    const offsets = [2, 5, 7];
    it('sends on the configured day and stops once the balance is paid', () => {
        expect(dueReminderOffsets({
            issuedOn: '2026-12-05',
            today: '2026-12-07',
            offsets,
            sent: [],
            balance: 63_000,
        })).toEqual([2]);
        expect(dueReminderOffsets({
            issuedOn: '2026-12-05',
            today: '2026-12-08',
            offsets,
            sent: [],
            balance: 63_000,
        })).toEqual([]);
        expect(dueReminderOffsets({
            issuedOn: '2026-12-05',
            today: '2026-12-10',
            offsets,
            sent: [2],
            balance: 0,
        })).toEqual([]);
    });
    it('does not send the same reminder twice', () => {
        expect(dueReminderOffsets({
            issuedOn: '2026-12-05',
            today: '2026-12-07',
            offsets,
            sent: [2],
            balance: 63_000,
        })).toEqual([]);
    });
    it('sends the weekly statement on its weekday only while money is owed', () => {
        expect(weekStart('2026-12-07')).toBe('2026-12-07');
        expect(statementDue(1, '2026-12-07', 63_000, false)).toBe(true);
        expect(statementDue(1, '2026-12-07', 63_000, true)).toBe(false);
        expect(statementDue(1, '2026-12-10', 63_000, false)).toBe(false);
        expect(statementDue(1, '2026-12-14', 0, false)).toBe(false);
    });
    it('uses two, five and seven days when the setting is missing', () => {
        expect(reminderDayList(undefined)).toEqual([2, 5, 7]);
        expect(reminderDayList([7, 2, 2, 5])).toEqual([2, 5, 7]);
    });
});
