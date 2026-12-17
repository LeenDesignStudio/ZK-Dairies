import { describe, expect, it } from 'vitest';
import { reviewerLogin, reviewerMatches } from './reviewer.js';
describe('reviewer sign-in', () => {
    it('stays off when neither value is set', () => {
        expect(reviewerLogin(undefined, undefined, 'REVIEWER_CUSTOMER')).toBeNull();
        expect(reviewerLogin('', '   ', 'REVIEWER_CUSTOMER')).toBeNull();
    });
    it('accepts a phone and a 6-digit code, and rejects a half pair', () => {
        const login = reviewerLogin('03001110001', '246810', 'REVIEWER_CUSTOMER');
        expect(login).toEqual({ phone: '+923001110001', code: '246810' });
        expect(reviewerMatches(login, '+923001110001', '246810')).toBe(true);
        expect(reviewerMatches(login, '+923001110002', '246810')).toBe(false);
        expect(reviewerMatches(login, '+923001110001', '000000')).toBe(false);
        expect(reviewerMatches(null, '+923001110001', '246810')).toBe(false);
        expect(() => reviewerLogin('+923001110001', undefined, 'REVIEWER_CUSTOMER')).toThrow(/REVIEWER_CUSTOMER/);
        expect(() => reviewerLogin('+923001110001', '12345', 'REVIEWER_CUSTOMER')).toThrow(/6-digit/);
    });
});
