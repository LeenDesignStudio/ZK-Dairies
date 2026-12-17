import { describe, expect, it } from 'vitest';
import { inQuietHours, parseSendAt, pickChannel, prefFor, referralWhere, segmentWhere, templateName, winBackWhere } from './rules.js';
describe('notification rules', () => {
    it('holds sends from 21:00 until 08:00 Karachi and allows the end of the window', () => {
        expect(inQuietHours(new Date('2026-01-01T15:59:00.000Z'), '21:00', '08:00')).toBe(false);
        expect(inQuietHours(new Date('2026-01-01T16:00:00.000Z'), '21:00', '08:00')).toBe(true);
        expect(inQuietHours(new Date('2026-01-01T02:59:00.000Z'), '21:00', '08:00')).toBe(true);
        expect(inQuietHours(new Date('2026-01-01T03:00:00.000Z'), '21:00', '08:00')).toBe(false);
        expect(inQuietHours(new Date('2026-01-01T08:00:00.000Z'), '21:00', '08:00')).toBe(false);
    });
    it('picks one allowed channel and skips WhatsApp without opt-in', () => {
        expect(pickChannel({ push: true, sms: true, whatsapp: true, whatsappOptIn: true, hasPushToken: true })).toBe('PUSH');
        expect(pickChannel({ push: true, sms: true, whatsapp: true, whatsappOptIn: true, hasPushToken: false })).toBe('SMS');
        expect(pickChannel({ push: false, sms: false, whatsapp: true, whatsappOptIn: true, hasPushToken: false })).toBe('WHATSAPP');
        expect(pickChannel({ push: false, sms: false, whatsapp: true, whatsappOptIn: false, hasPushToken: false })).toBeNull();
        expect(pickChannel({ push: false, sms: false, whatsapp: false, whatsappOptIn: true, hasPushToken: true })).toBeNull();
    });
    it('names a template per event and reads a Karachi send time', () => {
        expect(templateName('LOW_BALANCE')).toBe('wallet_low_balance');
        expect(templateName('CAMPAIGN')).toBe('campaign_message');
        expect(parseSendAt('2026-12-08T09:00')?.toISOString()).toBe('2026-12-08T04:00:00.000Z');
        expect(parseSendAt('not-a-time')).toBeNull();
        expect(segmentWhere({ status: 'PAUSED' })).toEqual({ subscriptions: { some: { status: 'PAUSED' } } });
        expect(segmentWhere({})).toEqual({ id: { in: [] } });
        expect(winBackWhere()).toEqual({ OR: [{ status: 'INACTIVE' }, { subscriptions: { some: { status: 'PAUSED' } } }] });
        expect(referralWhere()).toEqual({ status: 'ACTIVE', subscriptions: { some: { status: 'ACTIVE' } } });
    });
    it('turns one topic off without touching the others', () => {
        const on = { push: false, sms: true, whatsapp: true, whatsappOptIn: true, hasPushToken: false };
        const topics = { OFFERS: { push: true, sms: false, whatsapp: false } };
        expect(pickChannel(prefFor(on, topics, 'CAMPAIGN'))).toBeNull();
        expect(pickChannel(prefFor(on, topics, 'DELIVERY'))).toBe('SMS');
        expect(pickChannel(prefFor(on, 'broken', 'CAMPAIGN'))).toBe('SMS');
    });
});
