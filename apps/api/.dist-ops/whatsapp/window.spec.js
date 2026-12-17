import { describe, expect, it } from 'vitest';
import { SERVICE_WINDOW_MS, serviceWindowOpen } from './window.js';
describe('24-hour window', () => {
    const now = new Date('2026-03-02T12:00:00.000Z');
    it('stays open until the moment 24 hours have passed', () => {
        expect(serviceWindowOpen(null, now)).toBe(false);
        expect(serviceWindowOpen(new Date(now.getTime() - SERVICE_WINDOW_MS + 1), now)).toBe(true);
        expect(serviceWindowOpen(new Date(now.getTime() - SERVICE_WINDOW_MS), now)).toBe(false);
    });
});
