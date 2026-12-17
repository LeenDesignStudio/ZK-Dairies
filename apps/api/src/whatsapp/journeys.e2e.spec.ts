import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { recordWebhook } from './inbox.js';
import { parseWebhook } from './parse-webhook.js';
import { readText } from './intent.js';
import { signWhatsApp } from './signature.js';
import type { WhatsAppStore } from './store.js';
import type { InboundMessage, StatusUpdate } from './parse-webhook.js';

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

const here = dirname(fileURLToPath(import.meta.url));

function recorded(name: string): unknown {
  return JSON.parse(readFileSync(join(here, 'fixtures', name), 'utf8')) as unknown;
}

const apiUrl = process.env.E2E_API_URL ?? '';
const secret = process.env.WHATSAPP_APP_SECRET ?? '';
const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN ?? '';

describe('recorded WhatsApp journeys', () => {
  it('reads the menu, bill, complaint, missed-delivery, proof, and status payloads', async () => {
    const store = new MemoryStore();
    const names = ['menu.json', 'bill.json', 'complaint.json', 'missed.json', 'proof.json', 'status.json'];
    for (const name of names) {
      const result = await recordWebhook(store, recorded(name));
      expect(result.duplicates).toBe(0);
    }
    expect(store.messages.map((row) => row.id)).toEqual([
      'wamid.E2E.MENU',
      'wamid.E2E.BILL',
      'wamid.E2E.COMPLAINT',
      'wamid.E2E.MISSED',
      'wamid.E2E.PROOF',
    ]);
    expect(store.messages.map((row) => readText(row.body, { today: '2026-12-05', prompt: null, unitMl: null }).name)).toEqual(['menu', 'invoice', 'support', 'missed', 'menu']);
    expect(store.messages[4]?.mediaId).toBe('media.e2e.proof');
    expect(store.statuses).toEqual([{ id: 'wamid.E2E.OUT', status: 'DELIVERED' }]);
    const again = await recordWebhook(store, recorded('bill.json'));
    expect(again).toEqual({ created: 0, duplicates: 1, createdIds: [] });
  });

  it.skipIf(apiUrl.length === 0 || secret.length === 0)(
    'accepts a signed payload and rejects a bad signature',
    async () => {
      const body = readFileSync(join(here, 'fixtures', 'bill.json'));
      const ok = await fetch(`${apiUrl}/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': signWhatsApp(secret, body),
        },
        body,
      });
      expect(ok.status).toBe(201);
      const again = await fetch(`${apiUrl}/webhooks/whatsapp`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-hub-signature-256': signWhatsApp(secret, body),
        },
        body,
      });
      expect(again.status).toBe(201);
      const bad = await fetch(`${apiUrl}/webhooks/whatsapp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=00' },
        body,
      });
      expect(bad.status).toBe(401);
    },
  );

  it.skipIf(apiUrl.length === 0 || verifyToken.length === 0)('answers the webhook handshake', async () => {
    const url = new URL(`${apiUrl}/webhooks/whatsapp`);
    url.searchParams.set('hub.mode', 'subscribe');
    url.searchParams.set('hub.verify_token', verifyToken);
    url.searchParams.set('hub.challenge', 'e2e-challenge');
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('e2e-challenge');
  });

  it('keeps the recorded bill text intact', () => {
    const parsed = parseWebhook(recorded('bill.json'));
    expect(parsed.messages[0]?.body).toBe('bill');
  });
});
