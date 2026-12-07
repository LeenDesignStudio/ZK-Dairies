import { describe, expect, it } from 'vitest';
import { flush, queueDecision } from './queue';

describe('offline queue', () => {
  it('drops a finished or conflicting action and stops when the network fails', async () => {
    expect(queueDecision(200)).toBe('drop');
    expect(queueDecision(409)).toBe('drop');
    expect(queueDecision(400)).toBe('drop');
    expect(queueDecision(null)).toBe('retry');
    expect(queueDecision(503)).toBe('retry');
    expect(queueDecision(401)).toBe('retry');
    const removed: string[] = [];
    const items = [
      { id: '1', path: '/run/location', body: '{}' },
      { id: '2', path: '/run/shift', body: '{}' },
    ];
    const statuses = [409, null];
    await flush(
      items,
      async () => statuses.shift() ?? null,
      async (id) => {
        removed.push(id);
      },
    );
    expect(removed).toEqual(['1']);
  });
});
