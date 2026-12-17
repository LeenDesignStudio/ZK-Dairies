import { Prisma } from '@zk/db';
import { describe, expect, it } from 'vitest';
import { recordWebhook } from './inbox.js';
import { isDuplicateError } from './store.js';
class MemoryStore {
    messages = [];
    statuses = [];
    ensureCustomer() {
        return Promise.resolve('customer');
    }
    ensureConversation() {
        return Promise.resolve('conversation');
    }
    insertInbound(message) {
        if (this.messages.some((row) => row.id === message.id)) {
            return Promise.resolve('duplicate');
        }
        this.messages.push(message);
        return Promise.resolve('created');
    }
    applyStatus(update) {
        this.statuses.push(update);
        return Promise.resolve();
    }
    latestInboundAt() {
        return Promise.resolve(null);
    }
    findTemplate() {
        return Promise.resolve(null);
    }
    createOutbound() {
        return Promise.resolve('out');
    }
    outboundStatus() {
        return Promise.resolve(null);
    }
    markSent() {
        return Promise.resolve();
    }
    markFailed() {
        return Promise.resolve();
    }
}
const payload = {
    entry: [
        {
            changes: [
                {
                    value: {
                        messages: [
                            { from: '923001112222', id: 'wamid.IN.1', timestamp: '1710000000', type: 'text', text: { body: 'hello' } },
                        ],
                        statuses: [{ id: 'wamid.OUT.1', status: 'delivered' }],
                    },
                },
            ],
        },
    ],
};
describe('webhook dedupe', () => {
    it('stores one row when the same WhatsApp message is delivered twice', async () => {
        const store = new MemoryStore();
        const first = await recordWebhook(store, payload);
        const second = await recordWebhook(store, payload);
        expect(first).toEqual({ created: 1, duplicates: 0, createdIds: ['wamid.IN.1'] });
        expect(second).toEqual({ created: 0, duplicates: 1, createdIds: [] });
        expect(store.messages).toHaveLength(1);
        expect(store.messages[0]?.body).toBe('hello');
        expect(store.statuses).toEqual([
            { id: 'wamid.OUT.1', status: 'DELIVERED' },
            { id: 'wamid.OUT.1', status: 'DELIVERED' },
        ]);
    });
    it('recognises a unique-constraint failure from Prisma', () => {
        const error = new Prisma.PrismaClientKnownRequestError('unique', {
            code: 'P2002',
            clientVersion: 'test',
        });
        expect(isDuplicateError(error)).toBe(true);
        expect(isDuplicateError(new Error('other'))).toBe(false);
    });
});
