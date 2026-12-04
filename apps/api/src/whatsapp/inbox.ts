import type { ParsedWebhook } from './parse-webhook.js';
import { parseWebhook } from './parse-webhook.js';
import type { WhatsAppStore } from './store.js';

export async function recordWebhook(
  store: WhatsAppStore,
  payload: unknown,
): Promise<{ created: number; duplicates: number }> {
  const parsed: ParsedWebhook = parseWebhook(payload);
  let created = 0;
  let duplicates = 0;
  for (const message of parsed.messages) {
    const result = await store.insertInbound(message);
    if (result === 'created') {
      created += 1;
    } else {
      duplicates += 1;
    }
  }
  for (const status of parsed.statuses) {
    await store.applyStatus(status);
  }
  return { created, duplicates };
}
