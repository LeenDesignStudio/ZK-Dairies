import { describe, expect, it } from 'vitest';
import { parseWebhook } from './parse-webhook.js';
import { attachInboundProof } from './proof.js';
describe('payment proof photos', () => {
    it('reads an image id from the webhook and stores it on the conversation', async () => {
        const parsed = parseWebhook({
            entry: [{
                    changes: [{
                            value: {
                                messages: [{
                                        from: '923001110001',
                                        id: 'wamid.proof',
                                        timestamp: '1',
                                        type: 'image',
                                        image: { id: 'media-1', mime_type: 'image/jpeg' },
                                    }],
                            },
                        }],
                }],
        });
        const message = parsed.messages[0];
        expect(message).toMatchObject({ body: '[image]', mediaId: 'media-1', mediaType: 'image/jpeg' });
        const saved = [];
        const store = {
            find: () => Promise.resolve({ id: 'msg_1', mediaKey: null }),
            save: (id, key) => {
                saved.push({ id, key });
                return Promise.resolve();
            },
        };
        const key = await attachInboundProof(message ?? { from: 'x', id: 'x', timestamp: 1, body: '' }, { put: (input) => Promise.resolve({ key: input.key }) }, store);
        expect(key).toBe('payments/wamid.proof');
        expect(saved).toEqual([{ id: 'msg_1', key: 'payments/wamid.proof' }]);
    });
    it('reads captions, files, template buttons and shared locations', () => {
        const read = (message) => parseWebhook({ entry: [{ changes: [{ value: { messages: [{ from: '923001110001', id: 'wamid.x', timestamp: '1', ...message }] } }] }] }).messages[0];
        expect(read({ type: 'image', image: { id: 'm1', mime_type: 'image/jpeg', caption: 'Paid 1,960' } })).toMatchObject({ body: '[image] Paid 1,960', caption: 'Paid 1,960' });
        expect(read({ type: 'document', document: { id: 'm2', mime_type: 'application/pdf' } })).toMatchObject({ mediaId: 'm2', mediaType: 'application/pdf' });
        expect(read({ type: 'button', button: { payload: 'pay', text: 'Pay now' } })).toMatchObject({ body: 'Pay now', replyId: 'pay' });
        expect(read({ type: 'location', location: { latitude: 31.48, longitude: 74.44 } })).toMatchObject({ location: { lat: '31.480000', lng: '74.440000' } });
    });
});
