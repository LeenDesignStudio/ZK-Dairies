import { describe, expect, it } from 'vitest';
import { planSchedule } from './plan.js';
const active = {
    id: 'sub_01',
    slot: 'MORNING',
    qtyPerDay: 1,
    status: 'ACTIVE',
    startDate: '2026-03-01',
    zoneId: 'zone_dha',
    zoneSlots: ['MORNING', 'EVENING'],
    pauses: [],
};
function scheduled(date, status = 'SCHEDULED') {
    return {
        id: `del_${date}`,
        subscriptionId: 'sub_01',
        date,
        slot: 'MORNING',
        qty: 1,
        status,
        zoneId: 'zone_dha',
        riderId: 'rider_01',
    };
}
describe('delivery schedule', () => {
    it('skips a pause that overlaps the window and leaves the other days scheduled', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [],
            subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-08' }] }],
            existing: [],
        });
        const byDate = Object.fromEntries(planned.map((row) => [row.date, row.status]));
        expect(byDate['2026-12-05']).toBe('SCHEDULED');
        expect(byDate['2026-12-06']).toBe('SKIPPED');
        expect(byDate['2026-12-07']).toBe('SKIPPED');
        expect(byDate['2026-12-08']).toBe('SKIPPED');
        expect(byDate['2026-12-09']).toBe('SCHEDULED');
        expect(planned).toHaveLength(7);
    });
    it('skips only the one day a WhatsApp skip covers', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [],
            subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-06' }] }],
            existing: [],
        });
        expect(planned.find((row) => row.date === '2026-12-06')?.status).toBe('SKIPPED');
        expect(planned.find((row) => row.date === '2026-12-07')?.status).toBe('SCHEDULED');
    });
    it('skips a holiday for every subscription and keeps the rider already assigned', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [{ date: '2026-12-07', zoneIds: [], slots: ['MORNING', 'EVENING'] }],
            subscriptions: [active],
            existing: [scheduled('2026-12-07')],
        });
        const holiday = planned.find((row) => row.date === '2026-12-07');
        expect(holiday?.status).toBe('SKIPPED');
        expect(holiday?.riderId).toBe('rider_01');
        expect(planned.find((row) => row.date === '2026-12-06')?.status).toBe('SCHEDULED');
    });
    it('does not overwrite a delivery that is already out', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [{ date: '2026-12-05', zoneIds: [], slots: ['MORNING', 'EVENING'] }],
            subscriptions: [active],
            existing: [scheduled('2026-12-05', 'OUT')],
        });
        expect(planned.some((row) => row.date === '2026-12-05')).toBe(false);
    });
    it('removes a paused subscription and a cancelled one from the schedule', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [],
            subscriptions: [
                { ...active, status: 'PAUSED' },
                { ...active, id: 'sub_02', status: 'CANCELLED' },
            ],
            existing: [{ ...scheduled('2026-12-05'), id: 'del_cancel', subscriptionId: 'sub_02' }],
        });
        expect(planned.every((row) => row.status === 'SKIPPED')).toBe(true);
        expect(planned.some((row) => row.subscriptionId === 'sub_02' && row.date === '2026-12-05')).toBe(true);
        expect(planned.some((row) => row.subscriptionId === 'sub_02' && row.date === '2026-12-06')).toBe(false);
    });
    it('skips a slot the zone does not offer', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            holidays: [],
            subscriptions: [{ ...active, slot: 'EVENING', zoneSlots: ['MORNING'] }],
            existing: [{ ...scheduled('2026-12-05'), slot: 'EVENING' }],
        });
        expect(planned).toEqual([
            expect.objectContaining({ date: '2026-12-05', slot: 'EVENING', status: 'SKIPPED' }),
        ]);
    });
    it('is idempotent when the same window is planned again', () => {
        const input = {
            today: '2026-12-05',
            holidays: [{ date: '2026-12-07', zoneIds: [], slots: ['MORNING', 'EVENING'] }],
            subscriptions: [{ ...active, pauses: [{ fromDate: '2026-12-06', toDate: '2026-12-06' }] }],
            existing: [scheduled('2026-12-05', 'OUT'), scheduled('2026-12-08')],
        };
        const first = planSchedule(input);
        const existing = [
            ...input.existing.filter((row) => row.status === 'OUT'),
            ...first.map((row, index) => ({ ...row, id: `next_${index}` })),
        ];
        expect(planSchedule({ ...input, existing })).toEqual(first);
    });
    it('closes only the zones and slots a holiday names', () => {
        const run = (holiday) => planSchedule({ today: '2026-12-05', holidays: [{ date: '2026-12-07', ...holiday }], subscriptions: [active], existing: [] }).find((row) => row.date === '2026-12-07')?.status;
        expect(run({ zoneIds: ['zone_dha'], slots: ['MORNING'] })).toBe('SKIPPED');
        expect(run({ zoneIds: ['zone_gulberg'], slots: ['MORNING'] })).toBe('SCHEDULED');
        expect(run({ zoneIds: [], slots: ['EVENING'] })).toBe('SCHEDULED');
    });
    it('plans only the chosen weekdays and uses a one-day quantity on its own date', () => {
        const planned = planSchedule({
            today: '2026-12-07',
            holidays: [],
            subscriptions: [{ ...active, days: [1, 3], dayQty: new Map([['2026-12-09', 3]]) }],
            existing: [],
        });
        expect(planned.map((row) => [row.date, row.qty])).toEqual([
            ['2026-12-07', 1],
            ['2026-12-09', 3],
        ]);
    });
    it('keeps a day past the cut-off at its old quantity and slot after the plan changes', () => {
        const planned = planSchedule({
            today: '2026-12-05',
            frozenBefore: '2026-12-07',
            holidays: [],
            subscriptions: [{ ...active, slot: 'EVENING', qtyPerDay: 3 }],
            existing: [scheduled('2026-12-06'), scheduled('2026-12-07')],
        });
        const on = (date) => planned.filter((row) => row.date === date && row.status === 'SCHEDULED').map((row) => [row.slot, row.qty]);
        expect(on('2026-12-06')).toEqual([['MORNING', 1]]);
        expect(on('2026-12-07')).toEqual([['EVENING', 3]]);
    });
});
