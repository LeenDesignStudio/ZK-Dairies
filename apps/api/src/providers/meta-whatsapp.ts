import { toGraphMessage } from './graph-message.js';
import type {
  WhatsAppButtons,
  WhatsAppFlow,
  WhatsAppList,
  WhatsAppOutbound,
  WhatsAppProvider,
  WhatsAppTemplate,
  WhatsAppText,
} from './types.js';

export type GraphPost = (url: string, token: string, body: unknown) => Promise<{ id: string }>;

export type MetaWhatsAppConfig = {
  token?: string;
  phoneNumberId?: string;
  graphVersion?: string;
};

function messageId(payload: unknown): string | null {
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

export async function postGraph(url: string, token: string, body: unknown): Promise<{ id: string }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json().catch(() => null);
  const id = messageId(payload);
  if (!response.ok || !id) {
    throw new Error(`WhatsApp send failed (${response.status})`);
  }
  return { id };
}

export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'meta';

  constructor(
    private readonly config: MetaWhatsAppConfig = {},
    private readonly post: GraphPost = postGraph,
  ) {}

  async send(input: WhatsAppOutbound): Promise<{ id: string }> {
    const token = this.config.token;
    const phoneNumberId = this.config.phoneNumberId;
    if (!token || !phoneNumberId) {
      throw new Error('not configured');
    }
    const version = this.config.graphVersion ?? 'v22.0';
    const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
    return this.post(url, token, toGraphMessage(input));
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
