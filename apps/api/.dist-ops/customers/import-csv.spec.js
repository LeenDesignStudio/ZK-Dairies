import { describe, expect, it } from 'vitest';
import { planImport } from './import-csv.js';
const dha = {
    id: 'zone_dha',
    name: 'DHA',
    active: true,
    slots: ['MORNING'],
    polygon: {
        type: 'Polygon',
        coordinates: [
            [
                [74.4, 31.45],
                [74.48, 31.45],
                [74.48, 31.52],
                [74.4, 31.52],
                [74.4, 31.45],
            ],
        ],
    },
};
const catalog = {
    zones: [dha],
    products: [
        { id: 'product_1l', name: 'Full cream milk', unit: '1L', active: true },
        { id: 'product_500ml', name: 'Full cream milk', unit: '0.5L', active: true },
        { id: 'old', name: 'Old milk', unit: '1L', active: false },
    ],
    phones: new Set(['+923001110001']),
};
const header = 'name,phone,address,lat,lng,product,qty,slot,startDate';
function file(rows) {
    return [header, ...rows].join('\n');
}
describe('customer import', () => {
    it('assigns the zone and keeps a quoted address', () => {
        const plan = planImport(file(['Ayesha,+92 300 222 3344,"12, Street",31.48,74.44,1L,2,morning,2026-12-14,UR,yes']), catalog);
        expect(plan.errors).toEqual([]);
        expect(plan.ready).toHaveLength(1);
        expect(plan.ready[0]).toMatchObject({
            row: 2,
            phone: '+923002223344',
            address: '12, Street',
            zoneName: 'DHA',
            productId: 'product_1l',
            qtyPerDay: 2,
            slot: 'MORNING',
            language: 'EN',
            whatsappOptIn: false,
        });
    });
    it('reads optional language and WhatsApp columns', () => {
        const plan = planImport(`${header},language,whatsapp\nAyesha,923002223355,Street,31.48,74.44,1L,1,MORNING,2026-12-14,ur,yes\n`, catalog);
        expect(plan.ready[0]).toMatchObject({ language: 'UR', whatsappOptIn: true, label: 'Home' });
    });
    it('reports each bad row and still accepts the good one', () => {
        const plan = planImport(file([
            'Ayesha,923002223366,Street,31.48,74.44,1L,1,MORNING,2026-12-14',
            'Outside,923002223377,Far,30,70,1L,1,MORNING,2026-12-14',
            'Ayesha again,923002223366,Street,31.48,74.44,1L,1,MORNING,2026-12-14',
            'Existing,923001110001,Street,31.48,74.44,1L,1,MORNING,2026-12-14',
            'Pack,923002223388,Street,31.48,74.44,Full cream milk,1,MORNING,2026-12-14',
            'Evening,923002223399,Street,31.48,74.44,1L,1,EVENING,2026-12-14',
            'Too many,923002223400,Street,31.48,74.44,1L,11,MORNING,2026-12-14',
            'Date,923002223411,Street,31.48,74.44,0.5L,1,MORNING,14-12-2026',
        ]), catalog);
        expect(plan.ready.map((row) => row.phone)).toEqual(['+923002223366']);
        expect(plan.existing).toEqual([{ row: 5, phone: '923001110001', message: 'This phone is already a customer' }]);
        expect(plan.errors.map(({ row, message }) => ({ row, message }))).toEqual([
            { row: 3, message: 'This address is outside the delivery area' },
            { row: 4, message: 'This phone is already in the file' },
            { row: 6, message: 'Name the pack size, for example 1L' },
            { row: 7, message: 'This zone does not offer that slot' },
            { row: 8, message: 'Quantity must be from 1 to 10' },
            { row: 9, message: 'Start date must be YYYY-MM-DD' },
        ]);
    });
    it('rejects a file that is missing a column', () => {
        const plan = planImport('name,phone\nAyesha,923002223366\n', catalog);
        expect(plan.ready).toEqual([]);
        expect(plan.errors[0]?.message).toContain('startDate');
    });
    it('rejects an empty file and a file that is too long', () => {
        expect(planImport('', catalog).errors[0]?.message).toBe('The file has no customers');
        const rows = Array.from({ length: 2001 }, (_, index) => `Person,92300${String(index).padStart(7, '0')},Street,31.48,74.44,1L,1,MORNING,2026-12-14`);
        expect(planImport(file(rows), catalog).errors[0]?.message).toContain('2000');
    });
});
