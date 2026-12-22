import type {
  EmailProvider,
  MapsProvider,
  MaskProvider,
  PushProvider,
  SmsProvider,
  StorageProvider,
  WhatsAppButtons,
  WhatsAppFlow,
  WhatsAppList,
  WhatsAppOutbound,
  WhatsAppProvider,
  WhatsAppTemplate,
  WhatsAppText,
} from './types.js';
import { etaFromPoints } from './travel.js';

export type StoredWhatsApp = { id: string } & WhatsAppOutbound;

export class FakeWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'fake';
  readonly sent: StoredWhatsApp[] = [];

  async send(input: WhatsAppOutbound): Promise<{ id: string }> {
    const id = `wa_${this.sent.length + 1}`;
    this.sent.push({ id, ...input });
    console.info(`[whatsapp] ${input.kind} to ${input.to}`);
    return { id };
  }

  sendText(input: WhatsAppText): Promise<{ id: string }> {
    return this.send({ kind: 'text', ...input });
  }

  sendTemplate(input: WhatsAppTemplate): Promise<{ id: string }> {
    return this.send({ kind: 'template', ...input });
  }

  sendButtons(input: WhatsAppButtons): Promise<{ id: string }> {
    return this.send({ kind: 'buttons', ...input });
  }

  sendList(input: WhatsAppList): Promise<{ id: string }> {
    return this.send({ kind: 'list', ...input });
  }

  sendFlow(input: WhatsAppFlow): Promise<{ id: string }> {
    return this.send({ kind: 'flow', ...input });
  }
}

export class FakeSmsProvider implements SmsProvider {
  readonly name = 'fake';
  readonly sent: { id: string; to: string; body: string }[] = [];

  async send(input: { to: string; body: string }): Promise<{ id: string }> {
    const id = `sms_${this.sent.length + 1}`;
    this.sent.push({ id, ...input });
    console.info(`[sms] to ${input.to}: ${input.body}`);
    return { id };
  }
}

export class FakeEmailProvider implements EmailProvider {
  readonly name = 'fake';
  readonly sent: { id: string; to: string; subject: string; body: string }[] = [];

  async send(input: { to: string; subject: string; body: string }): Promise<{ id: string }> {
    const id = `mail_${this.sent.length + 1}`;
    this.sent.push({ id, ...input });
    console.info(`[email] ${input.subject}`);
    return { id };
  }
}

export class FakeMapsProvider implements MapsProvider {
  readonly name = 'fake';
  readonly queries: string[] = [];

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async geocode(address: string): Promise<{ lat: string; lng: string; formatted: string }> {
    this.queries.push(address);
    console.info(`[maps] geocode ${address}`);
    return { lat: '31.520400', lng: '74.358700', formatted: address };
  }

  async optimiseRoute(): Promise<string[] | null> {
    return null;
  }

  async eta(input: { origin: { lat: string; lng: string }; destination: { lat: string; lng: string } }) {
    return etaFromPoints(input.origin, input.destination);
  }

  attribution(): string {
    return 'OpenStreetMap';
  }

  async tile(z: number, x: number, y: number): Promise<{ body: Uint8Array; contentType: string }> {
    const response = await this.fetchImpl(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
      headers: { 'User-Agent': 'ZKPremier/1.0 (local map)' },
    });
    if (!response.ok) {
      throw new Error('not configured');
    }
    return { body: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') ?? 'image/png' };
  }
}

export class FakeStorageProvider implements StorageProvider {
  readonly name = 'fake';
  readonly files = new Map<string, { body: Uint8Array; contentType: string }>();

  async put(input: { key: string; body: Uint8Array; contentType: string }): Promise<{ key: string }> {
    this.files.set(input.key, { body: input.body, contentType: input.contentType });
    console.info(`[storage] put ${input.key}`);
    return { key: input.key };
  }

  async signedUrl(key: string): Promise<string> {
    console.info(`[storage] url ${key}`);
    return `memory://${key}`;
  }
}

export const MASKED_NUMBER = '+922100000000';

export class FakeMaskProvider implements MaskProvider {
  readonly name = 'fake';
  readonly calls: { from: string; to: string }[] = [];

  async mask(input: { from: string; to: string }): Promise<{ number: string }> {
    this.calls.push(input);
    console.info(`[mask] ${input.from}`);
    return { number: MASKED_NUMBER };
  }
}

export class LiveMaskProvider implements MaskProvider {
  readonly name = 'live';

  mask(): Promise<{ number: string }> {
    return Promise.reject(new Error('not configured'));
  }
}

export class FakePushProvider implements PushProvider {
  readonly name = 'fake';
  readonly sent: { id: string; token: string; title: string; body: string }[] = [];

  async send(input: { token: string; title: string; body: string }): Promise<{ id: string }> {
    const id = `push_${this.sent.length + 1}`;
    this.sent.push({ id, ...input });
    console.info(`[push] to ${input.token}`);
    return { id };
  }
}
