import { etaFromPoints } from './travel.js';
export class FakeWhatsAppProvider {
    name = 'fake';
    sent = [];
    async send(input) {
        const id = `wa_${this.sent.length + 1}`;
        this.sent.push({ id, ...input });
        console.info(`[whatsapp] ${input.kind} to ${input.to}`);
        return { id };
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
export class FakeSmsProvider {
    name = 'fake';
    sent = [];
    async send(input) {
        const id = `sms_${this.sent.length + 1}`;
        this.sent.push({ id, ...input });
        console.info(`[sms] to ${input.to}`);
        return { id };
    }
}
export class FakeEmailProvider {
    name = 'fake';
    sent = [];
    async send(input) {
        const id = `mail_${this.sent.length + 1}`;
        this.sent.push({ id, ...input });
        console.info(`[email] ${input.subject}`);
        return { id };
    }
}
export class FakeMapsProvider {
    fetchImpl;
    name = 'fake';
    queries = [];
    constructor(fetchImpl = fetch) {
        this.fetchImpl = fetchImpl;
    }
    async geocode(address) {
        this.queries.push(address);
        console.info(`[maps] geocode ${address}`);
        return { lat: '31.520400', lng: '74.358700', formatted: address };
    }
    async optimiseRoute() {
        return null;
    }
    async eta(input) {
        return etaFromPoints(input.origin, input.destination);
    }
    attribution() {
        return 'OpenStreetMap';
    }
    async tile(z, x, y) {
        const response = await this.fetchImpl(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
            headers: { 'User-Agent': 'ZKPremier/1.0 (local map)' },
        });
        if (!response.ok) {
            throw new Error('not configured');
        }
        return { body: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'image/png' };
    }
}
export class FakeStorageProvider {
    name = 'fake';
    files = new Map();
    async put(input) {
        this.files.set(input.key, { body: input.body, contentType: input.contentType });
        console.info(`[storage] put ${input.key}`);
        return { key: input.key };
    }
    async signedUrl(key) {
        console.info(`[storage] url ${key}`);
        return `memory://${key}`;
    }
}
export const MASKED_NUMBER = '+922100000000';
export class FakeMaskProvider {
    name = 'fake';
    calls = [];
    async mask(input) {
        this.calls.push(input);
        console.info(`[mask] ${input.from}`);
        return { number: MASKED_NUMBER };
    }
}
export class LiveMaskProvider {
    name = 'live';
    mask() {
        return Promise.reject(new Error('not configured'));
    }
}
export class FakePushProvider {
    name = 'fake';
    sent = [];
    async send(input) {
        const id = `push_${this.sent.length + 1}`;
        this.sent.push({ id, ...input });
        console.info(`[push] to ${input.token}`);
        return { id };
    }
}
//# sourceMappingURL=fake.js.map