import { describe, expect, it } from 'vitest';
import { zoneForPoint, type ZoneShape } from './zone.js';

const dha: ZoneShape = {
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

const gulberg: ZoneShape = {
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

const modelTown: ZoneShape = {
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

  it('skips an inactive zone and picks the smallest zone when polygons overlap', () => {
    const closed = { ...dha, name: 'AAA', active: false };
    expect(zoneForPoint([closed], 31.48, 74.44)).toBeNull();
    // Model Town (0.05 x 0.04) is smaller than Gulberg (0.05 x 0.05), whatever the name order.
    expect(zoneForPoint([gulberg, modelTown], 31.505, 74.34)?.name).toBe('Model Town');
  });

  it('lets a named area win over the city-wide fallback that contains it', () => {
    const city: ZoneShape = {
      ...dha,
      id: 'zone_lahore_other',
      name: 'A Lahore (other)',
      polygon: {
        type: 'Polygon',
        coordinates: [
          [
            [74.0, 31.2],
            [74.7, 31.2],
            [74.7, 31.8],
            [74.0, 31.8],
            [74.0, 31.2],
          ],
        ],
      },
    };
    expect(zoneForPoint([city, dha], 31.48, 74.44)?.name).toBe('DHA');
    expect(zoneForPoint([city, dha], 31.3, 74.1)?.name).toBe('A Lahore (other)');
  });

  it('breaks a tie between equal polygons by name', () => {
    const twin = { ...gulberg, id: 'zone_twin', name: 'Abid Market' };
    expect(zoneForPoint([gulberg, twin], 31.52, 74.35)?.name).toBe('Abid Market');
  });
});
