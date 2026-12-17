import { toGraphMessage } from './graph-message.js';
function messageId(payload) {
    if (typeof payload !== 'object' || payload === null || !('messages' in payload)) {
        return null;
    }
    const messages = payload.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
        return null;
    }
    const first = messages[0];
    if (typeof first !== 'object' || first === null || !('id' in first) || typeof first.id !== 'string') {
        return null;
    }
    return first.id;
}
export async function postGraph(url, token, body) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    const id = messageId(payload);
    if (!response.ok || !id) {
        throw new Error(`WhatsApp send failed (${response.status})`);
    }
    return { id };
}
export class MetaWhatsAppProvider {
    config;
    post;
    name = 'meta';
    constructor(config = {}, post = postGraph) {
        this.config = config;
        this.post = post;
    }
    async send(input) {
        const token = this.config.token;
        const phoneNumberId = this.config.phoneNumberId;
        if (!token || !phoneNumberId) {
            throw new Error('not configured');
        }
        const version = this.config.graphVersion ?? 'v22.0';
        const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
        return this.post(url, token, toGraphMessage(input));
    }
    sendText(input) {
        return this.send({ kind: 'text', ...input });
    }
    sendTemplate(input) {
        return this.send({ kind: 'template', ...input });
    }
    sendButtons(input) {
        return this.send({ kind: 'buttons', ...input });
    }
    sendList(input) {
        return this.send({ kind: 'list', ...input });
    }
    sendFlow(input) {
        return this.send({ kind: 'flow', ...input });
    }
}
//# sourceMappingURL=meta-whatsapp.js.map