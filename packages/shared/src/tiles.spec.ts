import { describe, expect, it } from 'vitest';
import { LIVE_REFRESH_MS, pointFromTile, tileOf } from './tiles';

describe('map tiles', () => {
  it('refreshes inside a minute and round-trips a Lahore point', () => {
    expect(LIVE_REFRESH_MS).toBeGreaterThanOrEqual(30_000);
    expect(LIVE_REFRESH_MS).toBeLessThanOrEqual(60_000);
    const tile = tileOf(31.5204, 74.3587, 12);
    const point = pointFromTile(tile.x, tile.y, 12);
    expect(point.lat).toBeCloseTo(31.5204, 4);
    expect(point.lng).toBeCloseTo(74.3587, 4);
  });
});
