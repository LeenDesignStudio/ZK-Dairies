/** Store a customer payment photo on the conversation message that carried it. */
export async function attachInboundProof(message, storage, store) {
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
//# sourceMappingURL=proof.js.map