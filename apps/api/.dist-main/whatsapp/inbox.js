import { parseWebhook } from './parse-webhook.js';
export async function recordWebhook(store, payload) {
    const parsed = parseWebhook(payload);
    let created = 0;
    let duplicates = 0;
    const createdIds = [];
    for (const message of parsed.messages) {
        const result = await store.insertInbound(message);
        if (result === 'created') {
            created += 1;
            createdIds.push(message.id);
        }
        else {
            duplicates += 1;
        }
    }
    for (const status of parsed.statuses) {
        await store.applyStatus(status);
    }
    return { created, duplicates, createdIds };
}
//# sourceMappingURL=inbox.js.map