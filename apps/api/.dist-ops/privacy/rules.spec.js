import { describe, expect, it } from 'vitest';
import { isSealed, open, openOutput, seal, sealInput } from '@zk/db';
import { promoBlocked, refundReview, topUpReview } from './rules.js';
const KEY = 'test-field-key-0123456789abcdef';
describe('field seal', () => {
    it('seals a phone so the stored value is not the phone, and opens it again', () => {
        const stored = seal(KEY, 'phone', '+923001110001');
        expect(isSealed(stored)).toBe(true);
        expect(stored).not.toContain('923001110001');
        expect(open(KEY, 'phone', stored)).toBe('+923001110001');
        expect(seal(KEY, 'phone', '+923001110001')).toBe(stored);
        expect(seal(KEY, 'text', '+923001110001')).not.toBe(stored);
    });
    it('leaves a value saved before sealing readable', () => {
        expect(open(KEY, 'phone', '+923001110001')).toBe('+923001110001');
        expect(open(KEY, 'phone', 'zk1.not-a-real-seal')).toBe('zk1.not-a-real-seal');
    });
    it('seals a lookup and opens the row that comes back', () => {
        const args = { where: { phone: { equals: '+923001110001' } }, data: { text: 'House 1' } };
        sealInput(KEY, args);
        expect(isSealed(args.where.phone.equals)).toBe(true);
        expect(isSealed(args.data.text)).toBe(true);
        const row = { phone: args.where.phone.equals, text: args.data.text, name: 'Sana' };
        expect(openOutput(KEY, row)).toEqual({ phone: '+923001110001', text: 'House 1', name: 'Sana' });
    });
});
describe('payment fraud rules', () => {
    it('reviews the third top-up in an hour and a refund after a promo', () => {
        expect(topUpReview(2)).toBeNull();
        expect(topUpReview(3)).toBe('Too many top-ups in one hour');
        expect(refundReview(false)).toBeNull();
        expect(refundReview(true)).toBe('A refund was asked after a promo');
        expect(promoBlocked(false)).toBe(false);
        expect(promoBlocked(true)).toBe(true);
    });
});
