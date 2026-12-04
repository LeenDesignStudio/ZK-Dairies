import { Prisma } from '@zk/db';
import { describe, expect, it } from 'vitest';
import { recordWebhook } from './inbox.js';
import type { InboundMessage, StatusUpdate } from './parse-webhook.js';
import { isDuplicateError, type WhatsAppStore } from './store.js';

class MemoryStore implements WhatsAppStore {
  readonly messages: InboundMessage[] = [];
  readonly statuses: StatusUpdate[] = [];

  ensureCustomer(): Promise<string> {
    return Promise.resolve('customer');
  }
  ensureConversation(): Promise<string> {
    return Promise.resolve('conversation');
  }
  insertInbound(message: InboundMessage): Promise<'created' | 'duplicate'> {
    if (this.messages.some((row) => row.id === message.id)) {
      return Promise.resolve('duplicate');
    }
    this.messages.push(message);
    return Promise.resolve('created');
  }
  applyStatus(update: StatusUpdate): Promise<void> {
    this.statuses.push(update);
    return Promise.resolve();
  }
  latestInboundAt(): Promise<Date | null> {
    return Promise.resolve(null);
  }
  findTemplate(): Promise<{ approved: boolean } | null> {
    return Promise.resolve(null);
  }
  createOutbound(): Promise<string> {
    return Promise.resolve('out');
  }
  outboundStatus(): Promise<string | null> {
    return Promise.resolve(null);
  }
  markSent(): Promise<void> {
    return Promise.resolve();
  }
  markFailed(): Promise<void> {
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
