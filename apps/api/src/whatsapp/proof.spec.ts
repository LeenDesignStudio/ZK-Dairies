import { describe, expect, it } from 'vitest';
import { parseWebhook } from './parse-webhook.js';
import { attachInboundProof, type ProofStore } from './proof.js';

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
    const saved: { id: string; key: string }[] = [];
    const store: ProofStore = {
      find: () => Promise.resolve({ id: 'msg_1', mediaKey: null }),
      save: (id, key) => {
        saved.push({ id, key });
        return Promise.resolve();
      },
    };
    const key = await attachInboundProof(
      message ?? { from: 'x', id: 'x', timestamp: 1, body: '' },
      { put: (input) => Promise.resolve({ key: input.key }) },
      store,
    );
    expect(key).toBe('payments/wamid.proof');
    expect(saved).toEqual([{ id: 'msg_1', key: 'payments/wamid.proof' }]);
  });
});
