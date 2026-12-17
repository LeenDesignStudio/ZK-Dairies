import { describe, expect, it } from 'vitest';
import { batchesNearExpiry, loadOutByProduct, mondayOf, qtyBetween, stockOnHand, temperatureAlert } from './balance.js';
const milk = { productId: 'product_1l', name: 'Full cream milk', unit: '1L' };
const small = { productId: 'product_500ml', name: 'Full cream milk', unit: '0.5L' };
describe('stock on hand', () => {
    const rows = [
        { ...milk, type: 'IN', qty: 10, date: '2026-12-01' },
        { ...milk, type: 'OUT_TO_ROUTE', qty: 4, date: '2026-12-02' },
        { ...milk, type: 'RETURN', qty: 1, date: '2026-12-03' },
        { ...milk, type: 'WASTE', qty: 2, date: '2026-12-03' },
        { ...small, type: 'IN', qty: 6, date: '2026-12-03' },
        { ...milk, type: 'OUT_TO_ROUTE', qty: 9, date: '2026-12-04' },
    ];
    it('is received minus load-out plus returns minus waste', () => {
        expect(stockOnHand(rows, '2026-12-03')).toEqual([
            {
                ...small,
                received: 6,
                loadOut: 0,
                returned: 0,
                waste: 0,
                onHand: 6,
                loadOutOnDate: 0,
            },
            {
                ...milk,
                received: 10,
                loadOut: 4,
                returned: 1,
                waste: 2,
                onHand: 5,
                loadOutOnDate: 0,
            },
        ]);
    });
    it('stops at the chosen date and keeps that day\'s load-out separate', () => {
        const onSecond = stockOnHand(rows, '2026-12-02');
        expect(onSecond.find((row) => row.productId === 'product_1l')).toMatchObject({
            onHand: 6,
            loadOut: 4,
            loadOutOnDate: 4,
            returned: 0,
            waste: 0,
        });
        expect(onSecond.some((row) => row.productId === 'product_500ml')).toBe(false);
        expect(stockOnHand(rows, '2026-12-04').find((row) => row.productId === 'product_1l')?.onHand).toBe(-4);
    });
    it('sums a manifest by product', () => {
        expect(loadOutByProduct([
            { productId: 'product_1l', qty: 2 },
            { productId: 'product_500ml', qty: 1 },
            { productId: 'product_1l', qty: 3 },
            { productId: 'product_1l', qty: 0 },
        ])).toEqual([
            { productId: 'product_1l', qty: 5 },
            { productId: 'product_500ml', qty: 1 },
        ]);
    });
    it('lists batches that expire inside the window, including those already past', () => {
        const batches = [
            { id: 'a', name: 'Full cream milk', unit: '1L', qty: 10, received: '2026-12-01', expiry: '2026-12-04', source: 'Farm' },
            { id: 'b', name: 'Full cream milk', unit: '1L', qty: 4, received: '2026-12-02', expiry: '2026-12-08', source: 'Farm' },
            { id: 'c', name: 'Full cream milk', unit: '0.5L', qty: 2, received: '2026-12-05', expiry: '2026-12-06', source: 'Later' },
            { id: 'd', name: 'Full cream milk', unit: '1L', qty: 1, received: '2026-12-06', expiry: '2026-12-07', source: 'Future' },
            { id: 'e', name: 'Full cream milk', unit: '1L', qty: 1, received: '2026-12-01', expiry: '2026-12-09', source: 'Farm' },
        ];
        expect(batchesNearExpiry(batches, '2026-12-05', 3).map((batch) => batch.id)).toEqual(['a', 'c', 'b']);
        expect(batchesNearExpiry(batches, '2026-12-05', 3).find((batch) => batch.id === 'a')?.expired).toBe(true);
    });
    it('sums waste from Monday through the selected day', () => {
        expect(mondayOf('2026-12-11')).toBe('2026-12-07');
        expect(qtyBetween([
            { type: 'WASTE', qty: 2, date: '2026-12-08' },
            { type: 'WASTE', qty: 3, date: '2026-12-11' },
            { type: 'WASTE', qty: 4, date: '2026-12-12' },
            { type: 'RETURN', qty: 9, date: '2026-12-11' },
            { type: 'WASTE', qty: 0, date: '2026-12-10' },
        ], 'WASTE', '2026-12-07', '2026-12-11')).toBe(5);
    });
    it('alerts only outside the inclusive cold-chain range', () => {
        expect(temperatureAlert(4, 0, 4)).toBe(false);
        expect(temperatureAlert(0, 0, 4)).toBe(false);
        expect(temperatureAlert(4.1, 0, 4)).toBe(true);
        expect(temperatureAlert(-0.1, 0, 4)).toBe(true);
    });
});
