import { describe, expect, it } from 'vitest';
import { manifestPdf } from './manifest-pdf.js';
import { autoAssign, nearestNeighbour, orderStops, pouchTotals } from './route-order.js';
const depot = { lat: 31.5, lng: 74.3 };
describe('dispatch totals and route order', () => {
    it('sums pouches by product and ignores skipped rows', () => {
        const totals = pouchTotals([
            { productId: 'product_1l', name: 'Full cream milk', unit: '1L', qty: 2, status: 'SCHEDULED' },
            { productId: 'product_1l', name: 'Full cream milk', unit: '1L', qty: 1, status: 'OUT' },
            { productId: 'product_500ml', name: 'Full cream milk', unit: '0.5L', qty: 4, status: 'DELIVERED' },
            { productId: 'product_500ml', name: 'Full cream milk', unit: '0.5L', qty: 9, status: 'SKIPPED' },
        ]);
        expect(totals).toEqual([
            { productId: 'product_500ml', name: 'Full cream milk', unit: '0.5L', qty: 4 },
            { productId: 'product_1l', name: 'Full cream milk', unit: '1L', qty: 3 },
        ]);
    });
    it('assigns each zone to the rider who covers it and balances two riders', () => {
        const updates = autoAssign([
            { id: 'a', zoneId: 'zone_dha', qty: 2, riderId: null, status: 'SCHEDULED' },
            { id: 'b', zoneId: 'zone_dha', qty: 2, riderId: null, status: 'SCHEDULED' },
            { id: 'c', zoneId: 'zone_gulberg', qty: 1, riderId: null, status: 'SCHEDULED' },
            { id: 'd', zoneId: 'zone_dha', qty: 1, riderId: 'rider_01', status: 'SCHEDULED' },
            { id: 'e', zoneId: 'zone_far', qty: 1, riderId: null, status: 'SCHEDULED' },
        ], [
            { id: 'rider_01', zoneIds: ['zone_dha'] },
            { id: 'rider_02', zoneIds: ['zone_dha'] },
            { id: 'rider_03', zoneIds: ['zone_gulberg'] },
        ]);
        expect(updates).toEqual([
            { id: 'a', riderId: 'rider_02' },
            { id: 'b', riderId: 'rider_01' },
            { id: 'c', riderId: 'rider_03' },
        ]);
    });
    it('orders stops from the depot by nearest neighbour', () => {
        const order = nearestNeighbour(depot, [
            { id: 'far', lat: 31.8, lng: 74.3 },
            { id: 'near', lat: 31.51, lng: 74.3 },
            { id: 'mid', lat: 31.6, lng: 74.3 },
        ]);
        expect(order).toEqual(['near', 'mid', 'far']);
    });
    it('uses a maps order when the provider returns every stop once', () => {
        const stops = [
            { id: 'near', lat: 31.51, lng: 74.3 },
            { id: 'far', lat: 31.8, lng: 74.3 },
        ];
        expect(orderStops(depot, stops, ['far', 'near'])).toEqual(['far', 'near']);
        expect(orderStops(depot, stops, null)).toEqual(['near', 'far']);
        expect(orderStops(depot, stops, ['far'])).toEqual(['near', 'far']);
    });
    it('orders 300 stops and keeps the pouch total equal to the schedule', () => {
        const stops = Array.from({ length: 300 }, (_, index) => ({
            id: `stop_${index}`,
            lat: 31.5 + index * 0.001,
            lng: 74.3,
        }));
        const rows = stops.map((_, index) => ({
            productId: index % 2 === 0 ? 'product_1l' : 'product_500ml',
            name: 'Full cream milk',
            unit: index % 2 === 0 ? '1L' : '0.5L',
            qty: 1,
            status: 'SCHEDULED',
        }));
        const started = Date.now();
        const order = nearestNeighbour(depot, stops);
        expect(Date.now() - started).toBeLessThan(1000);
        expect(new Set(order).size).toBe(300);
        expect(order[0]).toBe('stop_0');
        const totals = pouchTotals(rows);
        expect(totals.reduce((sum, row) => sum + row.qty, 0)).toBe(300);
    });
    it('puts the stop list in a PDF', () => {
        const bytes = manifestPdf(['ZK Premier Dairies', 'Ayesha Khan (House 12)', 'Load-out: 3']);
        const text = new TextDecoder().decode(bytes);
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain('Ayesha Khan \\(House 12\\)');
        expect(text).toContain('%%EOF');
    });
});
