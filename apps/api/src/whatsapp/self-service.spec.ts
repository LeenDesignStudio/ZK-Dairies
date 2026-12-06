import { describe, expect, it } from 'vitest';
import type { WhatsAppOutbound } from '../providers/types.js';
import { parseWebhook } from './parse-webhook.js';
import { serveSubscriber, type SelfStore, type Subscriber } from './self-service.js';

const midnight = new Date('2026-12-04T19:00:00.000Z');

function subscriber(overrides: Partial<Subscriber> = {}): Subscriber {
  return {
    customerId: 'cus_hina',
    subscriptionId: 'sub_hina',
    qtyPerDay: 1,
    slot: 'MORNING',
    status: 'ACTIVE',
    zoneId: 'zone_dha',
    zoneSlots: ['MORNING', 'EVENING'],
    deliveries: [{ id: 'del_tomorrow', date: '2026-12-05', slot: 'MORNING', qty: 1, status: 'SCHEDULED' }],
    pauses: [],
    invoice: null,
    balance: 0,
    ...overrides,
  };
}

class MemorySelf implements SelfStore {
  current: Subscriber | null;
  changes = 0;
  tickets: { subject: string }[] = [];
  handed = false;
  state: 'BOT' | 'HUMAN' = 'BOT';

  constructor(current: Subscriber | null) {
    this.current = current ? structuredClone(current) : null;
  }

  changeCutoff(): Promise<string> {
    return Promise.resolve('21:00');
  }
  subscriber(): Promise<Subscriber | null> {
    return Promise.resolve(this.current ? structuredClone(this.current) : null);
  }
  saveSubscriber(_previous: Subscriber, next: Subscriber, recordChange: boolean): Promise<void> {
    this.current = structuredClone(next);
    if (recordChange) {
      this.changes += 1;
    }
    return Promise.resolve();
  }
  addTicket(input: { subject: string }): Promise<void> {
    this.tickets.push({ subject: input.subject });
    return Promise.resolve();
  }
  setHandoff(): Promise<void> {
    this.handed = true;
    this.state = 'HUMAN';
    return Promise.resolve();
  }
  handoff(): Promise<'BOT' | 'HUMAN'> {
    return Promise.resolve(this.state);
  }
}

async function run(store: MemorySelf, body: string, replyId?: string, now = midnight): Promise<WhatsAppOutbound[]> {
  const sent: WhatsAppOutbound[] = [];
  await serveSubscriber(
    { from: '923009991111', id: `wamid.${body}`, timestamp: 1, body, ...(replyId ? { replyId } : {}) },
    '+923009991111',
    'en',
    { store, now, send: (message) => { sent.push(message); return Promise.resolve({ id: 'wa' }); } },
  );
  return sent;
}

describe('subscriber menu', () => {
  it('pauses from the next open date and skips that delivery, including at midnight Karachi', async () => {
    const store = new MemorySelf(subscriber());
    const sent = await run(store, 'band');
    expect(store.current?.status).toBe('PAUSED');
    expect(store.current?.pauses).toEqual([{ id: 'new-pause-2026-12-06', fromDate: '2026-12-06', toDate: '2099-12-31' }]);
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-05')?.status).toBe('SCHEDULED');
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-06')?.status).toBe('SKIPPED');
    expect(store.changes).toBe(1);
    expect(sent[0]).toMatchObject({ kind: 'text', body: 'Paused from 2026-12-06. Deliveries from that date are skipped.' });
  });

  it('at 9 pm the pause waits one more day, and just before 9 pm it starts tomorrow', async () => {
    const before = new MemorySelf(subscriber());
    await run(before, 'pause', undefined, new Date('2026-12-04T15:59:00.000Z'));
    expect(before.current?.pauses[0]?.fromDate).toBe('2026-12-05');
    expect(before.current?.deliveries.find((row) => row.date === '2026-12-05')?.status).toBe('SKIPPED');

    const atNine = new MemorySelf(subscriber());
    await run(atNine, 'ruk', undefined, new Date('2026-12-04T16:00:00.000Z'));
    expect(atNine.current?.pauses[0]?.fromDate).toBe('2026-12-06');
    expect(atNine.current?.deliveries.find((row) => row.date === '2026-12-05')?.status).toBe('SCHEDULED');
  });

  it('does not change a delivery that is already out', async () => {
    const store = new MemorySelf(subscriber({
      deliveries: [{ id: 'del_out', date: '2026-12-06', slot: 'MORNING', qty: 1, status: 'OUT' }],
    }));
    await run(store, 'pause');
    expect(store.current?.deliveries).toEqual([
      { id: 'del_out', date: '2026-12-06', slot: 'MORNING', qty: 1, status: 'OUT' },
    ]);
  });

  it('resumes and restores skipped deliveries', async () => {
    const store = new MemorySelf(subscriber({
      status: 'PAUSED',
      pauses: [{ id: 'pause_1', fromDate: '2026-12-06', toDate: '2099-12-31' }],
      deliveries: [{ id: 'del_skip', date: '2026-12-06', slot: 'MORNING', qty: 1, status: 'SKIPPED' }],
    }));
    const sent = await run(store, 'resume', 'resume');
    expect(store.current?.status).toBe('ACTIVE');
    expect(store.current?.pauses).toEqual([]);
    expect(store.current?.deliveries[0]?.status).toBe('SCHEDULED');
    expect(sent[0]).toMatchObject({ kind: 'text', body: 'Resumed from 2026-12-06.' });
  });

  it('changes quantity and slot, and rejects a slot the zone does not offer', async () => {
    const store = new MemorySelf(subscriber());
    await run(store, '2');
    expect(store.current?.qtyPerDay).toBe(2);
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-06')?.qty).toBe(2);
    await run(store, 'evening', 'evening');
    expect(store.current?.slot).toBe('EVENING');
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-06')?.slot).toBe('EVENING');

    const morningOnly = new MemorySelf(subscriber({ zoneSlots: ['MORNING'] }));
    const sent = await run(morningOnly, 'sham');
    expect(morningOnly.current?.slot).toBe('MORNING');
    expect(morningOnly.changes).toBe(0);
    expect(sent[0]).toMatchObject({ kind: 'text', body: 'That slot is not available in your area.' });
  });

  it('skips one day for kal nahi without pausing later days', async () => {
    const store = new MemorySelf(subscriber({
      deliveries: [
        { id: 'del_5', date: '2026-12-05', slot: 'MORNING', qty: 1, status: 'SCHEDULED' },
        { id: 'del_6', date: '2026-12-06', slot: 'MORNING', qty: 1, status: 'SCHEDULED' },
        { id: 'del_7', date: '2026-12-07', slot: 'MORNING', qty: 1, status: 'SCHEDULED' },
      ],
    }));
    await run(store, 'kal nahi', undefined, new Date('2026-12-04T15:59:00.000Z'));
    expect(store.current?.status).toBe('ACTIVE');
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-05')?.status).toBe('SKIPPED');
    expect(store.current?.deliveries.find((row) => row.date === '2026-12-06')?.status).toBe('SCHEDULED');
    expect(store.current?.pauses).toEqual([{ id: 'new-pause-2026-12-05-day', fromDate: '2026-12-05', toDate: '2026-12-05' }]);
  });

  it('marks a missed delivery once and opens one ticket', async () => {
    const store = new MemorySelf(subscriber({
      deliveries: [{ id: 'del_old', date: '2026-12-04', slot: 'MORNING', qty: 1, status: 'SCHEDULED' }],
    }));
    const asked = await run(store, 'doodh nahi aya');
    expect(asked[0]).toMatchObject({ kind: 'text', body: 'Which date was missed? Send it as YYYY-MM-DD.' });
    expect(store.tickets).toHaveLength(0);
    const sent = await run(store, '2026-12-04');
    expect(store.current?.deliveries[0]?.status).toBe('MISSED');
    expect(store.tickets).toEqual([{ subject: 'Missed delivery 2026-12-04' }]);
    expect(sent[0]).toMatchObject({ kind: 'text' });
    await run(store, '2026-12-04');
    expect(store.tickets).toHaveLength(1);
    const future = await run(store, '2026-12-08');
    expect(future[0]).toMatchObject({ kind: 'text', body: '2026-12-08 has not happened yet.' });
  });

  it('reads the latest invoice and hands the chat to support', async () => {
    const store = new MemorySelf(subscriber({
      invoice: { periodStart: '2026-12-01', periodEnd: '2026-12-07', total: 28000 },
      balance: 18000,
    }));
    const invoice = await run(store, 'bill');
    expect(invoice[0]).toMatchObject({ kind: 'text', body: 'Your invoice from 2026-12-01 to 2026-12-07 is PKR\u00a0280.00. Balance due is PKR\u00a0180.00.' });
    const none = new MemorySelf(subscriber());
    const empty = await run(none, 'invoice', 'invoice');
    expect(empty[0]).toMatchObject({ kind: 'text', body: 'You have no invoice yet.' });
    const support = await run(store, 'support', 'support');
    expect(store.handed).toBe(true);
    expect(store.tickets).toEqual([{ subject: 'Talk to support' }]);
    expect(support[0]).toMatchObject({ kind: 'text', body: 'Support will reply in this chat.' });
    const quiet = await run(store, 'hello');
    expect(quiet).toEqual([]);
    expect(store.state).toBe('HUMAN');
  });

  it('falls back to the menu and reads a list reply id', async () => {
    const store = new MemorySelf(subscriber());
    const sent = await run(store, 'hello there');
    expect(sent[0]?.kind).toBe('list');
    if (sent[0]?.kind === 'list') {
      expect(sent[0].sections[0]?.rows.map((row) => row.id)).toEqual([
        'pause',
        'resume',
        'qty',
        'slot',
        'skip',
        'missed',
        'invoice',
        'support',
      ]);
    }
    const parsed = parseWebhook({
      entry: [{ changes: [{ value: { messages: [{ from: '923009991111', id: 'wamid.list', timestamp: '1', type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'pause', title: 'Pause' } } }] } }] }],
    });
    expect(parsed.messages[0]?.replyId).toBe('pause');
    await serveSubscriber(parsed.messages[0] ?? { from: 'x', id: 'x', timestamp: 1, body: '' }, '+923009991111', 'en', {
      store,
      now: midnight,
      send: () => Promise.resolve({ id: 'wa' }),
    });
    expect(store.current?.status).toBe('PAUSED');
  });
});
