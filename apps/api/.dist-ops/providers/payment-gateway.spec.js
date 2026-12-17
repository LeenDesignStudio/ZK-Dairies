import { describe, expect, it } from 'vitest';
import { LivePaymentGateway, readSignedCallback } from './payment-gateway.js';
const recordedInquiry = {
    paid: 'true',
    failed: 'false',
    amount: '50000',
    gatewayRef: 'JC-1001',
    secureHash: 'ADA3B10C13079BA2007B163AD1ABE349512D27F092C3941658BFB51324359B05',
};
describe('payment gateways', () => {
    it('stays unconfigured until merchant credentials exist', async () => {
        const gateway = new LivePaymentGateway('jazzcash', null);
        await expect(gateway.checkout({ topUpId: 'top_1', amount: 50000 })).rejects.toThrow('not configured');
        await expect(gateway.inquire({ topUpId: 'top_1', amount: 50000 })).rejects.toThrow('not configured');
    });
    it('builds a hosted checkout with no card fields and checks a recorded inquiry', async () => {
        const gateway = new LivePaymentGateway('card', {
            name: 'card',
            merchantId: 'merchant-sandbox',
            secret: 'sandbox-salt',
            checkoutUrl: 'https://payments.sandbox.invalid/card',
            inquiryUrl: 'https://payments.sandbox.invalid/card/inquiry',
            returnUrl: 'http://localhost:8081/wallet',
        }, async () => new Response(JSON.stringify(recordedInquiry), { status: 200, headers: { 'content-type': 'application/json' } }));
        const session = await gateway.checkout({ topUpId: 'top_1', amount: 50000 });
        const url = session.url.toLowerCase();
        expect(url.startsWith('https://payments.sandbox.invalid/card?')).toBe(true);
        expect(url).not.toContain('cvv');
        expect(url).not.toContain('pan');
        expect(url).not.toContain('cardnumber');
        const inquiry = await gateway.inquire({ topUpId: 'top_1', amount: 50000 });
        expect(inquiry).toEqual({ paid: true, failed: false, amount: 50000, gatewayRef: 'JC-1001' });
    });
    it('rejects an inquiry whose hash was not recorded', async () => {
        const gateway = new LivePaymentGateway('jazzcash', {
            name: 'jazzcash',
            merchantId: 'merchant-sandbox',
            secret: 'sandbox-salt',
            checkoutUrl: 'https://payments.sandbox.invalid/jazzcash',
            inquiryUrl: 'https://payments.sandbox.invalid/jazzcash/inquiry',
            returnUrl: 'http://localhost:8081/wallet',
        }, async () => new Response(JSON.stringify({ ...recordedInquiry, secureHash: 'DEADBEEF' }), { status: 200 }));
        await expect(gateway.inquire({ topUpId: 'top_1', amount: 50000 })).rejects.toThrow('Payment signature is not valid');
        expect(readSignedCallback('sandbox-salt', 'jazzcash', { pp_SecureHash: 'nope' })).toBeNull();
    });
});
