import { describe, expect, it } from 'vitest';
import { GoogleMapsProvider } from './real.js';
import { etaFromMatrix, orderFromDirections } from './google-maps.js';
import { etaFromPoints } from './travel.js';
describe('maps adapter', () => {
    it('measures a local ETA without a road API and keeps nearest-neighbour when Google is not configured', async () => {
        const eta = etaFromPoints({ lat: '31.5204', lng: '74.3587' }, { lat: '31.5304', lng: '74.3587' });
        expect(eta).not.toBeNull();
        expect(eta?.meters ?? 0).toBeGreaterThan(1000);
        expect(eta?.seconds ?? 0).toBeGreaterThanOrEqual(60);
        const google = new GoogleMapsProvider();
        await expect(google.optimiseRoute({ origin: { lat: '31.5', lng: '74.3' }, stops: [{ id: 'a', lat: '31.5', lng: '74.4' }] })).rejects.toThrow('not configured');
        await expect(google.eta({ origin: { lat: '31.5', lng: '74.3' }, destination: { lat: '31.6', lng: '74.4' } })).rejects.toThrow('not configured');
    });
    it('uses a complete Google waypoint order and a distance-matrix ETA', async () => {
        expect(orderFromDirections({ routes: [{ waypoint_order: [1, 0] }] }, ['near', 'far'])).toEqual(['far', 'near']);
        expect(orderFromDirections({ routes: [{ waypoint_order: [0] }] }, ['near', 'far'])).toBeNull();
        expect(etaFromMatrix({ rows: [{ elements: [{ status: 'OK', duration: { value: 480 }, distance: { value: 3200 } }] }] })).toEqual({
            seconds: 480,
            meters: 3200,
        });
        const fetchImpl = (async (url) => {
            const href = String(url);
            if (href.includes('directions')) {
                return Response.json({ routes: [{ waypoint_order: [1, 0] }] });
            }
            if (href.includes('distancematrix')) {
                return Response.json({ rows: [{ elements: [{ status: 'OK', duration: { value: 90 }, distance: { value: 500 } }] }] });
            }
            return Response.json({});
        });
        const maps = new GoogleMapsProvider('test-key', fetchImpl);
        await expect(maps.optimiseRoute({
            origin: { lat: '31.5', lng: '74.3' },
            stops: [
                { id: 'near', lat: '31.51', lng: '74.31' },
                { id: 'far', lat: '31.6', lng: '74.4' },
            ],
        })).resolves.toEqual(['far', 'near']);
        await expect(maps.eta({ origin: { lat: '31.5', lng: '74.3' }, destination: { lat: '31.51', lng: '74.31' } })).resolves.toEqual({
            seconds: 90,
            meters: 500,
        });
    });
});
