import { describe, expect, it } from 'vitest';
import { toGraphMessage } from './graph-message.js';
import { MetaWhatsAppProvider } from './meta-whatsapp.js';
describe('Meta WhatsApp provider', () => {
    it('throws until the token and phone number are set', async () => {
        const provider = new MetaWhatsAppProvider();
        await expect(provider.sendText({ to: '+92300', body: 'hi' })).rejects.toThrow('not configured');
    });
    it('posts text, templates, buttons, lists and flows to the Cloud API', async () => {
        const calls = [];
        const provider = new MetaWhatsAppProvider({ token: 'token', phoneNumberId: '123', graphVersion: 'v22.0' }, (url, _token, body) => {
            calls.push({ url, body });
            return Promise.resolve({ id: `wamid.${calls.length}` });
        });
        await provider.sendText({ to: '+923001112222', body: 'hello' });
        await provider.sendTemplate({ to: '923001112222', name: 'invoice_ready', language: 'en', variables: ['12'] });
        await provider.sendButtons({ to: '923001112222', body: 'Pause?', buttons: [{ id: 'yes', title: 'Yes' }] });
        await provider.sendList({
            to: '923001112222',
            body: 'Choose',
            button: 'Menu',
            sections: [{ title: 'Actions', rows: [{ id: 'pause', title: 'Pause' }] }],
        });
        await provider.sendFlow({
            to: '923001112222',
            body: 'Register',
            flowId: 'flow-1',
            flowToken: 'token-1',
            cta: 'Open',
        });
        expect(calls[0]).toEqual({
            url: 'https://graph.facebook.com/v22.0/123/messages',
            body: toGraphMessage({ kind: 'text', to: '+923001112222', body: 'hello' }),
        });
        expect(calls).toHaveLength(5);
        expect(JSON.stringify(calls[1]?.body)).toContain('invoice_ready');
        expect(JSON.stringify(calls[2]?.body)).toContain('"type":"button"');
        expect(JSON.stringify(calls[3]?.body)).toContain('"type":"list"');
        expect(JSON.stringify(calls[4]?.body)).toContain('flow-1');
    });
});
