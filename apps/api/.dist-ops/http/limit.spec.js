import { describe, expect, it } from 'vitest';
import { limitGroup, take } from './limit.js';
describe('request limits', () => {
    it('limits sign-in and webhook calls, and leaves the rest alone', () => {
        expect(limitGroup('POST', '/auth/login')).toBe('auth');
        expect(limitGroup('POST', '/auth/refresh')).toBe('auth');
        expect(limitGroup('POST', '/auth/otp')).toBe('auth');
        expect(limitGroup('POST', '/auth/otp/verify')).toBe('auth');
        expect(limitGroup('POST', '/auth/otp/refresh')).toBe('auth');
        expect(limitGroup('POST', '/auth/customer/deletion')).toBe('auth');
        expect(limitGroup('POST', '/auth/customer/export')).toBe('auth');
        expect(limitGroup('POST', '/auth/onboard')).toBe('auth');
        expect(limitGroup('POST', '/auth/rider/otp')).toBe('auth');
        expect(limitGroup('POST', '/auth/rider/otp/verify')).toBe('auth');
        expect(limitGroup('POST', '/auth/rider/refresh')).toBe('auth');
        expect(limitGroup('GET', '/auth/me')).toBeNull();
        expect(limitGroup('GET', '/auth/customer')).toBeNull();
        expect(limitGroup('POST', '/webhooks/whatsapp')).toBe('webhook');
        expect(limitGroup('POST', '/webhooks/whatsapp/flows')).toBe('webhook');
        expect(limitGroup('POST', '/webhooks/payments/jazzcash')).toBe('webhook');
        expect(limitGroup('POST', '/billing/payments')).toBeNull();
    });
    it('rejects the call that passes the limit and allows a later window', () => {
        const buckets = new Map();
        expect(take(buckets, 'auth:1', 0, 2, 60_000).allowed).toBe(true);
        expect(take(buckets, 'auth:1', 1_000, 2, 60_000).allowed).toBe(true);
        const blocked = take(buckets, 'auth:1', 2_000, 2, 60_000);
        expect(blocked.allowed).toBe(false);
        expect(blocked.remaining).toBe(0);
        expect(blocked.retryAfterSeconds).toBe(58);
        expect(take(buckets, 'auth:1', 60_000, 2, 60_000).allowed).toBe(true);
        expect(take(buckets, 'auth:2', 2_000, 2, 60_000).allowed).toBe(true);
    });
});
