import { describe, expect, it } from 'vitest';
import { hashMatches } from './payment-hash.js';
const recorded = {
    pp_Amount: '50000',
    pp_BillReference: 'top_recorded',
    pp_ResponseCode: '000',
    pp_RetreivalReferenceNo: 'JC-1001',
    pp_SecureHash: '2C2688CAA551EAC3732AD41A14FD8703A4F4458724F0B7B15695686EBE5E8A94',
};
describe('payment integrity hash', () => {
    it('accepts a recorded callback and rejects a bad or swapped hash', () => {
        expect(hashMatches('zk-sandbox-integrity', recorded, recorded.pp_SecureHash)).toBe(true);
        expect(hashMatches('zk-sandbox-integrity', recorded, 'DEADBEEF')).toBe(false);
        const tampered = { ...recorded, pp_Amount: '50001' };
        expect(hashMatches('zk-sandbox-integrity', tampered, recorded.pp_SecureHash)).toBe(false);
        expect(hashMatches('other-secret', recorded, recorded.pp_SecureHash)).toBe(false);
    });
});
