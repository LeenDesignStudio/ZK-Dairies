import { describe, expect, it } from 'vitest';
import { buildBill, previousWeek, settleWeek } from './bill.js';
function delivery(overrides = {}) {
    return {
        date: '2026-12-01',
        qty: 1,
        status: 'DELIVERED',
        unitPrice: 28000,
        productId: 'product_1l',
        productName: 'Full cream milk',
        productUnit: '1L',
        ...overrides,
    };
}
describe('weekly bill', () => {
    it('bills the Monday to Sunday that ended before the run date', () => {
        expect(previousWeek('2026-12-07')).toEqual({ start: '2026-11-30', end: '2026-12-06' });
        expect(previousWeek('2026-12-05')).toEqual({ start: '2026-11-23', end: '2026-11-29' });
    });
    it('uses the price captured on each delivery when the price changes mid-week', () => {
        const bill = buildBill({
            alreadyIssued: false,
            carryForward: 0,
            adjustments: [],
            deliveries: [
                delivery({ date: '2026-12-01', qty: 2, unitPrice: 28000 }),
                delivery({ date: '2026-12-04', qty: 1, unitPrice: 30000 }),
            ],
        });
        expect(bill?.lines.map((line) => line.amount)).toEqual([56000, 30000]);
        expect(bill?.total).toBe(86000);
    });
    it('leaves out pauses, missed stops and failed stops', () => {
        const bill = buildBill({
            alreadyIssued: false,
            carryForward: 0,
            adjustments: [],
            deliveries: [
                delivery({ date: '2026-12-01', qty: 2 }),
                delivery({ date: '2026-12-02', status: 'SKIPPED', qty: 2 }),
                delivery({ date: '2026-12-03', status: 'MISSED' }),
                delivery({ date: '2026-12-04', status: 'FAILED' }),
                delivery({ date: '2026-12-05', status: 'SCHEDULED' }),
            ],
        });
        expect(bill?.lines).toHaveLength(1);
        expect(bill?.total).toBe(56000);
    });
    it('adds approved credits, debits and the unpaid balance brought forward', () => {
        const bill = buildBill({
            alreadyIssued: false,
            carryForward: 10000,
            adjustments: [
                { id: 'deb', type: 'DEBIT', amount: 5000, reason: 'Cooler bag' },
                { id: 'cred', type: 'CREDIT', amount: 2000, reason: 'Goodwill' },
            ],
            deliveries: [delivery({ qty: 1 })],
        });
        expect(bill?.total).toBe(28000 + 5000 - 2000 + 10000);
        expect(bill?.lines.map((line) => line.description)).toEqual([
            '2026-12-01 Full cream milk 1L',
            'Cooler bag',
            'Goodwill',
            'Balance brought forward',
        ]);
    });
    it('does not build a second invoice for a week that was already issued', () => {
        expect(buildBill({
            alreadyIssued: true,
            carryForward: 10000,
            adjustments: [],
            deliveries: [delivery()],
        })).toBeNull();
    });
    it('skips a customer with nothing to bill', () => {
        expect(buildBill({ alreadyIssued: false, carryForward: 0, adjustments: [], deliveries: [] })).toBeNull();
    });
    it('states the wallet customer and invoices the other customer for the same week without a second charge', () => {
        const stop = (id) => ({ id, ...delivery({ date: '2026-12-08' }) });
        const wallet = settleWeek({
            mode: 'WALLET',
            stops: [stop('wallet-stop')],
            charges: [{ deliveryId: 'wallet-stop', amount: 28000 }],
            adjustments: [],
            carryForward: 0,
            alreadyIssued: false,
            alreadyStated: false,
        });
        const invoice = settleWeek({
            mode: 'INVOICE',
            stops: [stop('invoice-stop')],
            charges: [],
            adjustments: [],
            carryForward: 0,
            alreadyIssued: false,
            alreadyStated: false,
        });
        const alreadyCharged = settleWeek({
            mode: 'INVOICE',
            stops: [stop('wallet-stop')],
            charges: [{ deliveryId: 'wallet-stop', amount: 28000 }],
            adjustments: [],
            carryForward: 0,
            alreadyIssued: false,
            alreadyStated: false,
        });
        expect(wallet).toEqual({
            kind: 'STATEMENT',
            total: 28000,
            lines: [{ deliveryId: 'wallet-stop', description: '2026-12-08 Full cream milk 1L', amount: 28000 }],
        });
        expect(invoice.kind).toBe('INVOICE');
        if (invoice.kind === 'INVOICE') {
            expect(invoice.bill.total).toBe(28000);
        }
        expect(alreadyCharged).toEqual({ kind: 'SKIP', reason: 'empty' });
    });
});
