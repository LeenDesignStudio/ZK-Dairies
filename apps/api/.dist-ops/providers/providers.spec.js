import { describe, expect, it, vi } from 'vitest';
import { createProviders } from './factory.js';
import { FakeSmsProvider, FakeWhatsAppProvider } from './fake.js';
import { S3StorageProvider } from './real.js';
const fakeEnv = {
    WHATSAPP_PROVIDER: 'fake',
    SMS_PROVIDER: 'fake',
    MAPS_PROVIDER: 'fake',
    STORAGE_PROVIDER: 'fake',
    PUSH_PROVIDER: 'fake',
    PAYMENTS_PROVIDER: 'fake',
    MASK_PROVIDER: 'fake',
    PAYMENTS_RETURN_URL: 'http://localhost:8081/wallet',
};
describe('providers', () => {
    it('boots with in-memory fakes and keeps what they send', async () => {
        vi.spyOn(console, 'info').mockImplementation(() => undefined);
        const providers = createProviders(fakeEnv);
        expect(providers.whatsapp).toBeInstanceOf(FakeWhatsAppProvider);
        expect(providers.sms).toBeInstanceOf(FakeSmsProvider);
        const text = await providers.whatsapp.sendText({ to: '+923001111111', body: 'hello' });
        const sms = await providers.sms.send({ to: '+923001111111', body: 'code' });
        const point = await providers.maps.geocode('DHA Lahore');
        const stored = await providers.storage.put({
            key: 'proofs/1',
            body: new Uint8Array([1, 2]),
            contentType: 'image/jpeg',
        });
        expect(text.id).toBe('wa_1');
        expect(providers.whatsapp.sent).toHaveLength(1);
        expect(sms.id).toBe('sms_1');
        expect(point).toEqual({ lat: '31.520400', lng: '74.358700', formatted: 'DHA Lahore' });
        expect(stored.key).toBe('proofs/1');
        expect(await providers.storage.signedUrl('proofs/1')).toBe('memory://proofs/1');
    });
    it('uses real adapters only when selected, and those throw until configured', async () => {
        vi.spyOn(console, 'info').mockImplementation(() => undefined);
        const providers = createProviders({
            WHATSAPP_PROVIDER: 'meta',
            SMS_PROVIDER: 'gateway',
            MAPS_PROVIDER: 'google',
            STORAGE_PROVIDER: 's3',
            PUSH_PROVIDER: 'gateway',
            PAYMENTS_PROVIDER: 'live',
            MASK_PROVIDER: 'live',
            PAYMENTS_RETURN_URL: 'http://localhost:8081/wallet',
        });
        await expect(providers.mask.mask({ from: '+923001110001', to: '+923009990000' })).rejects.toThrow('not configured');
        await expect(providers.whatsapp.sendText({ to: '+92300', body: 'hi' })).rejects.toThrow('not configured');
        await expect(providers.sms.send({ to: '+92300', body: 'hi' })).rejects.toThrow('not configured');
        await expect(providers.maps.geocode('Lahore')).rejects.toThrow('not configured');
        await expect(providers.push.send({ token: 'device', title: 'Low', body: 'Top up' })).rejects.toThrow('not configured');
        await expect(providers.payments.gateway('jazzcash').checkout({ topUpId: 'top_1', amount: 100 })).rejects.toThrow('not configured');
        const previous = {
            endpoint: process.env.S3_ENDPOINT,
            access: process.env.S3_ACCESS_KEY,
            secret: process.env.S3_SECRET_KEY,
            bucket: process.env.S3_BUCKET,
        };
        delete process.env.S3_ENDPOINT;
        delete process.env.S3_ACCESS_KEY;
        delete process.env.S3_SECRET_KEY;
        delete process.env.S3_BUCKET;
        await expect(providers.storage.put({ key: 'a', body: new Uint8Array(), contentType: 'text/plain' })).rejects.toThrow('not configured');
        if (previous.endpoint !== undefined)
            process.env.S3_ENDPOINT = previous.endpoint;
        if (previous.access !== undefined)
            process.env.S3_ACCESS_KEY = previous.access;
        if (previous.secret !== undefined)
            process.env.S3_SECRET_KEY = previous.secret;
        if (previous.bucket !== undefined)
            process.env.S3_BUCKET = previous.bucket;
    });
    it('stores an object through the injected S3 client', async () => {
        const seen = [];
        const storage = new S3StorageProvider({
            put: async (input) => {
                seen.push({ key: input.key, bytes: input.body.byteLength });
            },
            signedUrl: async (key) => `https://files.example/${key}`,
        });
        await expect(storage.put({ key: 'proofs/1', body: new Uint8Array([1, 2]), contentType: 'image/jpeg' })).resolves.toEqual({
            key: 'proofs/1',
        });
        expect(seen).toEqual([{ key: 'proofs/1', bytes: 2 }]);
        await expect(storage.signedUrl('proofs/1')).resolves.toBe('https://files.example/proofs/1');
    });
});
