import { describe, expect, it } from 'vitest';
import { OTP_MAX_ATTEMPTS, OTP_RESEND_MS, OTP_SEND_LIMIT, OTP_SEND_WINDOW_MS, customerPhone, decideSend, decideVerify, hashOtp, otpMatches, sixDigitCode, withinWindow, } from './otp.js';
describe('customer OTP rules', () => {
    it('keeps a phone with 10 to 15 digits and a leading plus', () => {
        expect(customerPhone('0300 111 0001')).toBe('+923001110001');
        expect(customerPhone('+92 300 111 0001')).toBe('+923001110001');
        expect(customerPhone('12345')).toBeNull();
        expect(customerPhone('1'.repeat(16))).toBeNull();
    });
    it('draws a 6-digit code and hashes it with the phone', () => {
        expect(sixDigitCode(() => 42)).toBe('000042');
        expect(sixDigitCode(() => 999_999)).toBe('999999');
        const hash = hashOtp('secret', '+923001110001', '000042');
        expect(otpMatches('secret', '+923001110001', '000042', hash)).toBe(true);
        expect(otpMatches('secret', '+923001110001', '000043', hash)).toBe(false);
        expect(otpMatches('secret', '+923001110002', '000042', hash)).toBe(false);
    });
    it('blocks a resend inside 60 seconds and the 6th send inside 15 minutes', () => {
        const now = 1_000_000;
        expect(decideSend({ lastSentAt: now - OTP_RESEND_MS + 1, phoneSends: 1, ipSends: 1, now }).ok).toBe(false);
        expect(decideSend({ lastSentAt: now - OTP_RESEND_MS, phoneSends: 1, ipSends: 1, now })).toEqual({
            ok: true,
        });
        expect(decideSend({ lastSentAt: null, phoneSends: OTP_SEND_LIMIT, ipSends: 0, now })).toEqual({
            ok: false,
            reason: 'phone',
        });
        expect(decideSend({ lastSentAt: null, phoneSends: 0, ipSends: OTP_SEND_LIMIT, now })).toEqual({
            ok: false,
            reason: 'ip',
        });
        expect(withinWindow([now - OTP_SEND_WINDOW_MS, now - 1], now, OTP_SEND_WINDOW_MS)).toEqual([now - 1]);
    });
    it('expires a code, locks after 5 attempts, and accepts a matching code before that', () => {
        expect(decideVerify({ exists: false, expired: false, attempts: 0, matches: true })).toEqual({
            ok: false,
            reason: 'missing',
        });
        expect(decideVerify({ exists: true, expired: true, attempts: 0, matches: true })).toEqual({
            ok: false,
            reason: 'expired',
        });
        expect(decideVerify({ exists: true, expired: false, attempts: OTP_MAX_ATTEMPTS, matches: true })).toEqual({
            ok: false,
            reason: 'locked',
        });
        expect(decideVerify({ exists: true, expired: false, attempts: 4, matches: false })).toEqual({
            ok: false,
            reason: 'mismatch',
        });
        expect(decideVerify({ exists: true, expired: false, attempts: 4, matches: true })).toEqual({ ok: true });
    });
});
