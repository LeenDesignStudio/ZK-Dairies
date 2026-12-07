export type OutboxItem = { id: string; path: string; body: string };

/** A finished or rejected action leaves the queue. A network or server failure stays and stops the rest. */
export function queueDecision(status: number | null): 'drop' | 'retry' {
  if (status === null || status >= 500 || status === 401) {
    return 'retry';
  }
  return 'drop';
}

export async function flush(
  items: readonly OutboxItem[],
  send: (item: OutboxItem) => Promise<number | null>,
  remove: (id: string) => Promise<void>,
): Promise<void> {
  for (const item of items) {
    const status = await send(item);
    if (queueDecision(status) === 'retry') {
      return;
    }
    await remove(item.id);
  }
}
