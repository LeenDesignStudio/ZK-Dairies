function record(value) {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return value;
    }
    return null;
}
function textOf(message) {
    const type = typeof message.type === 'string' ? message.type : 'unknown';
    const text = record(message.text);
    if (text && typeof text.body === 'string') {
        return text.body;
    }
    const button = record(message.button);
    if (button && typeof button.text === 'string') {
        return button.text;
    }
    const interactive = record(message.interactive);
    const reply = interactive ? record(interactive.button_reply) ?? record(interactive.list_reply) : null;
    if (reply && typeof reply.title === 'string') {
        return reply.title;
    }
    const nfm = interactive ? record(interactive.nfm_reply) : null;
    if (nfm && typeof nfm.body === 'string') {
        return nfm.body;
    }
    return `[${type}]`;
}
function replyIdOf(message) {
    const interactive = record(message.interactive);
    const reply = interactive ? record(interactive.button_reply) ?? record(interactive.list_reply) : null;
    if (reply && typeof reply.id === 'string' && reply.id.length > 0) {
        return reply.id;
    }
    const button = record(message.button);
    return button && typeof button.payload === 'string' && button.payload.length > 0 ? button.payload : undefined;
}
function mediaOf(message) {
    const image = record(message.image);
    const media = image ?? record(message.document);
    if (!media || typeof media.id !== 'string' || media.id.length === 0) {
        return null;
    }
    const mime = typeof media.mime_type === 'string' && media.mime_type.length > 0 ? media.mime_type : image ? 'image/jpeg' : 'application/pdf';
    return {
        mediaId: media.id,
        mediaType: mime,
        ...(typeof media.caption === 'string' && media.caption.trim().length > 0 ? { caption: media.caption.trim() } : {}),
    };
}
function locationOf(message) {
    const location = record(message.location);
    if (!location || typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
        return null;
    }
    return { lat: location.latitude.toFixed(6), lng: location.longitude.toFixed(6) };
}
function flowResponseOf(message) {
    const interactive = record(message.interactive);
    const nfm = interactive ? record(interactive.nfm_reply) : null;
    if (!nfm || typeof nfm.response_json !== 'string') {
        return undefined;
    }
    try {
        return JSON.parse(nfm.response_json);
    }
    catch {
        return nfm.response_json;
    }
}
function statusOf(value) {
    switch (value) {
        case 'sent':
            return 'SENT';
        case 'delivered':
            return 'DELIVERED';
        case 'read':
            return 'READ';
        case 'failed':
            return 'FAILED';
        default:
            return null;
    }
}
export function parseWebhook(payload) {
    const root = record(payload);
    const entries = root && Array.isArray(root.entry) ? root.entry : [];
    const messages = [];
    const statuses = [];
    for (const entry of entries) {
        const changes = record(entry)?.changes;
        if (!Array.isArray(changes)) {
            continue;
        }
        for (const change of changes) {
            const value = record(record(change)?.value);
            if (!value) {
                continue;
            }
            if (Array.isArray(value.messages)) {
                for (const item of value.messages) {
                    const message = record(item);
                    if (!message || typeof message.from !== 'string' || typeof message.id !== 'string') {
                        continue;
                    }
                    const timestamp = Number(message.timestamp);
                    const flowResponse = flowResponseOf(message);
                    const replyId = replyIdOf(message);
                    const media = mediaOf(message);
                    const location = locationOf(message);
                    messages.push({
                        from: message.from,
                        id: message.id,
                        timestamp: Number.isFinite(timestamp) ? timestamp : Math.floor(Date.now() / 1000),
                        body: media?.caption ? `${textOf(message)} ${media.caption}` : textOf(message),
                        ...(replyId !== undefined ? { replyId } : {}),
                        ...(flowResponse !== undefined ? { flowResponse } : {}),
                        ...(media ?? {}),
                        ...(location ? { location } : {}),
                    });
                }
            }
            if (Array.isArray(value.statuses)) {
                for (const item of value.statuses) {
                    const status = record(item);
                    if (!status || typeof status.id !== 'string' || typeof status.status !== 'string') {
                        continue;
                    }
                    const mapped = statusOf(status.status);
                    if (mapped) {
                        statuses.push({ id: status.id, status: mapped });
                    }
                }
            }
        }
    }
    return { messages, statuses };
}
//# sourceMappingURL=parse-webhook.js.map