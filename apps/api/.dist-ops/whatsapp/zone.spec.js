import { describe, expect, it } from 'vitest';
import { zoneForPoint } from './zone.js';
const dha = {
    id: 'zone_dha',
    name: 'DHA',
    active: true,
    slots: ['MORNING', 'EVENING'],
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
const gulberg = {
    id: 'zone_gulberg',
    name: 'Gulberg',
    active: true,
    slots: ['MORNING', 'EVENING'],
    polygon: {
        type: 'Polygon',
        coordinates: [
            [
                [74.33, 31.5],
                [74.38, 31.5],
                [74.38, 31.55],
                [74.33, 31.55],
                [74.33, 31.5],
            ],
        ],
    },
};
const modelTown = {
    ...gulberg,
    id: 'zone_model_town',
    name: 'Model Town',
    polygon: {
        type: 'Polygon',
        coordinates: [
            [
                [74.3, 31.47],
                [74.35, 31.47],
                [74.35, 31.51],
                [74.3, 31.51],
                [74.3, 31.47],
            ],
        ],
    },
};
describe('zone check', () => {
    it('matches a point inside a zone and ignores a point outside every zone', () => {
        expect(zoneForPoint([dha, gulberg], 31.48, 74.44)?.name).toBe('DHA');
        expect(zoneForPoint([dha, gulberg], 30, 70)).toBeNull();
    });
    it('skips an inactive zone and picks the first matching name when polygons overlap', () => {
        const closed = { ...dha, name: 'AAA', active: false };
        expect(zoneForPoint([closed], 31.48, 74.44)).toBeNull();
        expect(zoneForPoint([modelTown, gulberg], 31.505, 74.34)?.name).toBe('Gulberg');
    });
});
