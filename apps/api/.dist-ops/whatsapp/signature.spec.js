import { describe, expect, it } from 'vitest';
import { signWhatsApp, signatureValid } from './signature.js';
const secret = 'test-app-secret-0123456789abcdef';
describe('WhatsApp signature', () => {
    it('accepts a signature of the raw body and rejects a tampered one', () => {
        const raw = Buffer.from('{"entry":[]}', 'utf8');
        const signature = signWhatsApp(secret, raw);
        expect(signatureValid(secret, raw, signature)).toBe(true);
        expect(signatureValid(secret, Buffer.from('{"entry":[1]}', 'utf8'), signature)).toBe(false);
        expect(signatureValid(secret, raw, undefined)).toBe(false);
        expect(signatureValid(secret, raw, 'sha256=short')).toBe(false);
    });
});
