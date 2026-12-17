import { describe, expect, it } from 'vitest';
import { handoffAfter, slaDueAt, slaOverdue } from './handoff.js';
describe('hand-off', () => {
    it('gives the chat to a person and returns it to the bot', () => {
        expect(handoffAfter('BOT', 'support')).toBe('HUMAN');
        expect(handoffAfter('HUMAN', 'stay')).toBe('HUMAN');
        expect(handoffAfter('HUMAN', 'return')).toBe('BOT');
        expect(handoffAfter('BOT', 'stay')).toBe('BOT');
    });
    it('starts the SLA clock from the given hours and flags a missed deadline', () => {
        const now = new Date('2026-12-05T07:00:00.000Z');
        expect(slaDueAt(24, now).toISOString()).toBe('2026-12-06T07:00:00.000Z');
        expect(slaDueAt(0, now).toISOString()).toBe('2026-12-06T07:00:00.000Z');
        expect(slaOverdue(new Date('2026-12-05T06:00:00.000Z'), now)).toBe(true);
        expect(slaOverdue(new Date('2026-12-05T08:00:00.000Z'), now)).toBe(false);
        expect(slaOverdue(null, now)).toBe(false);
    });
});
