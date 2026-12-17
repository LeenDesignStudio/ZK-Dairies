import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, expired, flush, queueDecision, type OutboxItem } from './queue';

function item(id: string, state: OutboxItem['state'] = 'WAITING'): OutboxItem {
  return { id, path: '/run/shift', body: '{}', at: '2026-12-07T03:00:00.000Z', meta: { action: 'SHIFT_START' }, state, note: '' };
}

describe('offline queue', () => {
  it('keeps an action only when the server has not answered it', () => {
    expect([200, 201, 409].map(queueDecision)).toEqual(['sent', 'sent', 'sent']);
    expect([400, 404].map(queueDecision)).toEqual(['rejected', 'rejected']);
    expect([null, 401, 429, 503].map(queueDecision)).toEqual(['retry', 'retry', 'retry', 'retry']);
  });

  it('records why an action was refused and stops when the network fails', async () => {
    const settled: string[] = [];
    const results = [
      { status: 409, message: 'This stop is already finished' },
      { status: 400, message: 'The code is not valid' },
      { status: null, message: '' },
    ];
    const done = await flush(
      [item('0', 'SENT'), item('1'), item('2'), item('3'), item('4')],
      async () => results.shift() ?? { status: 200, message: '' },
      async (row, state, note) => {
        settled.push(`${row.id} ${state} ${note}`.trim());
      },
    );
    expect(done).toBe(false);
    expect(settled).toEqual(['1 SENT', '2 REJECTED The code is not valid']);
  });

  it('forgets old finished actions and never a waiting one', () => {
    const rows = [item('first'), ...Array.from({ length: HISTORY_LIMIT + 2 }, (_, index) => item(String(index), 'SENT'))];
    expect(expired(rows)).toEqual(['0', '1']);
  });
});
