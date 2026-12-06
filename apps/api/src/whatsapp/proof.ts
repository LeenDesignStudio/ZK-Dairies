import type { StorageProvider } from '../providers/types.js';
import type { InboundMessage } from './parse-webhook.js';

export type ProofRow = { id: string; mediaKey: string | null };

export type ProofStore = {
  find(providerMessageId: string): Promise<ProofRow | null>;
  save(id: string, mediaKey: string): Promise<void>;
};

/** Store a customer payment photo on the conversation message that carried it. */
export async function attachInboundProof(
  message: InboundMessage,
  storage: Pick<StorageProvider, 'put'>,
  store: ProofStore,
): Promise<string | null> {
  if (!message.mediaId) {
    return null;
  }
  const row = await store.find(message.id);
  if (!row) {
    return null;
  }
  if (row.mediaKey) {
    return row.mediaKey;
  }
  const key = `payments/${message.id}`;
  await storage.put({
    key,
    body: new TextEncoder().encode(message.mediaId),
    contentType: message.mediaType ?? 'image/jpeg',
  });
  await store.save(row.id, key);
  return key;
}
