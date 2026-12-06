export type InboundMessage = {
  from: string;
  id: string;
  timestamp: number;
  body: string;
  replyId?: string;
  flowResponse?: unknown;
  mediaId?: string;
  mediaType?: string;
};

export type StatusUpdate = {
  id: string;
  status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
};

export type ParsedWebhook = {
  messages: InboundMessage[];
  statuses: StatusUpdate[];
};

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function textOf(message: Record<string, unknown>): string {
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

function replyIdOf(message: Record<string, unknown>): string | undefined {
  const interactive = record(message.interactive);
  const reply = interactive ? record(interactive.button_reply) ?? record(interactive.list_reply) : null;
  if (reply && typeof reply.id === 'string' && reply.id.length > 0) {
    return reply.id;
  }
  return undefined;
}

function mediaOf(message: Record<string, unknown>): { mediaId: string; mediaType: string } | null {
  const image = record(message.image);
  if (!image || typeof image.id !== 'string' || image.id.length === 0) {
    return null;
  }
  const mime = typeof image.mime_type === 'string' && image.mime_type.length > 0 ? image.mime_type : 'image/jpeg';
  return { mediaId: image.id, mediaType: mime };
}

function flowResponseOf(message: Record<string, unknown>): unknown {
  const interactive = record(message.interactive);
  const nfm = interactive ? record(interactive.nfm_reply) : null;
  if (!nfm || typeof nfm.response_json !== 'string') {
    return undefined;
  }
  try {
    return JSON.parse(nfm.response_json) as unknown;
  } catch {
    return nfm.response_json;
  }
}

function statusOf(value: string): StatusUpdate['status'] | null {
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

export function parseWebhook(payload: unknown): ParsedWebhook {
  const root = record(payload);
  const entries = root && Array.isArray(root.entry) ? root.entry : [];
  const messages: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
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
          messages.push({
            from: message.from,
            id: message.id,
            timestamp: Number.isFinite(timestamp) ? timestamp : Math.floor(Date.now() / 1000),
            body: textOf(message),
            ...(replyId !== undefined ? { replyId } : {}),
            ...(flowResponse !== undefined ? { flowResponse } : {}),
            ...(media ?? {}),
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
