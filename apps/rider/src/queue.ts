export const ACTIONS = ['SHIFT_START', 'SHIFT_END', 'LOAD', 'DELIVER', 'FAIL', 'LATER', 'RETRY', 'CASH', 'WALLET', 'HANDOVER', 'REPORT', 'LOCATION'] as const;
export type Action = (typeof ACTIONS)[number];

/** What the rider sees on the sync screen: who it was for, and the proof, reason, or amount. */
export type Meta = { action: Action; name?: string; extra?: string; stopId?: string };

export type ItemState = 'WAITING' | 'SENT' | 'REJECTED';

export type OutboxItem = { id: string; path: string; body: string; at: string; meta: Meta; state: ItemState; note: string };

export const HISTORY_LIMIT = 30;

export type Decision = 'sent' | 'rejected' | 'retry';

/**
 * What to do after a try. No answer, a busy server, or an expired session stays in the queue.
 * A 409 means the server already has this action, so it counts as sent.
 */
export function queueDecision(status: number | null): Decision {
  if (status === null || status >= 500 || status === 401 || status === 408 || status === 429) {
    return 'retry';
  }
  return status < 300 || status === 409 ? 'sent' : 'rejected';
}

export type SendResult = { status: number | null; message: string };

/** Sends waiting items in the order they were made. The first one that cannot be sent stops the rest. */
export async function flush(
  items: readonly OutboxItem[],
  send: (item: OutboxItem) => Promise<SendResult>,
  settle: (item: OutboxItem, state: 'SENT' | 'REJECTED', note: string) => Promise<void>,
): Promise<boolean> {
  for (const item of items) {
    if (item.state !== 'WAITING') {
      continue;
    }
    const result = await send(item);
    const decision = queueDecision(result.status);
    if (decision === 'retry') {
      return false;
    }
    await settle(item, decision === 'sent' ? 'SENT' : 'REJECTED', decision === 'sent' ? '' : result.message);
  }
  return true;
}

/** Finished items to forget: the oldest past the limit. Waiting items are never dropped. */
export function expired(items: readonly OutboxItem[]): string[] {
  const finished = items.filter((item) => item.state !== 'WAITING');
  return finished.slice(0, Math.max(0, finished.length - HISTORY_LIMIT)).map((item) => item.id);
}
