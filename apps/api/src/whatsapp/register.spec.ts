import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import { answerFlow } from './flow-exchange.js';
import { handleNewMessages } from './journey.js';
import { parseWebhook } from './parse-webhook.js';
import { DuplicateSubmission, completeRegistration, type ProductChoice, type RegistrationInput, type RegistrationStore } from './register.js';
import type { SelfStore } from './self-service.js';
import type { ZoneShape } from './zone.js';

const dha: ZoneShape = {
  id: 'zone_dha',
  name: 'DHA',
  active: true,
  slots: ['MORNING', 'EVENING'],
  polygon: {
    type: 'Polygon',
    coordinates: [
      [
        [74.4, 31.45],
        [74.48, 31.45],
        [74.48, 31.52],
        [74.4, 31.52],
        [74.4, 31.45],
      ],
    ],
  },
};

const product: ProductChoice = { id: 'product_1l', name: 'Full cream milk', unit: '1L', active: true };

class MemoryStore implements RegistrationStore {
  readonly subscriptions: { phone: string; zoneId: string; startDate: string; slot: string; qty: number }[] = [];
  readonly leads: { phone: string; status: 'OUT_OF_ZONE'; name: string }[] = [];
  readonly submissions: { token: string; payload: Record<string, unknown> }[] = [];
  readonly zonesList: ZoneShape[];

  constructor(zones: ZoneShape[] = [dha]) {
    this.zonesList = zones;
  }

  zones(): Promise<ZoneShape[]> {
    return Promise.resolve(this.zonesList);
  }
  products(): Promise<ProductChoice[]> {
    return Promise.resolve([product]);
  }
  cutoff(): Promise<string> {
    return Promise.resolve('05:00');
  }
  hasSubscription(phone: string): Promise<boolean> {
    return Promise.resolve(this.subscriptions.some((row) => row.phone === phone));
  }
  submissionExists(token: string): Promise<boolean> {
    return Promise.resolve(this.submissions.some((row) => row.token === token));
  }
  language(): Promise<'EN' | 'UR'> {
    return Promise.resolve('EN');
  }
  saveSubscribed(input: RegistrationInput & { zoneId: string }): Promise<{ customerId: string; subscriptionId: string }> {
    if (this.submissions.some((row) => row.token === input.token)) {
      return Promise.reject(new DuplicateSubmission());
    }
    this.submissions.push({ token: input.token, payload: input.raw });
    this.subscriptions.push({
      phone: input.phone,
      zoneId: input.zoneId,
      startDate: input.startDate,
      slot: input.slot,
      qty: input.qtyPerDay,
    });
    this.leads.splice(0, this.leads.length, ...this.leads.filter((lead) => lead.phone !== input.phone));
    return Promise.resolve({ customerId: `cus_${input.phone}`, subscriptionId: `sub_${this.subscriptions.length}` });
  }
  saveLead(input: RegistrationInput): Promise<{ leadId: string }> {
    if (this.submissions.some((row) => row.token === input.token)) {
      return Promise.reject(new DuplicateSubmission());
    }
    this.submissions.push({ token: input.token, payload: input.raw });
    const existing = this.leads.find((lead) => lead.phone === input.phone);
    if (existing) {
      existing.name = input.name;
      return Promise.resolve({ leadId: `lead_${input.phone}` });
    }
    this.leads.push({ phone: input.phone, status: 'OUT_OF_ZONE', name: input.name });
    return Promise.resolve({ leadId: `lead_${input.phone}` });
  }
  noteSeen(input: { phone: string; token: string; raw: Record<string, unknown> }): Promise<void> {
    if (this.submissions.some((row) => row.token === input.token)) {
      return Promise.reject(new DuplicateSubmission());
    }
    this.submissions.push({ token: input.token, payload: input.raw });
    return Promise.resolve();
  }
}

function maps(lat: string, lng: string): MapsProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    name: 'fake',
    calls,
    geocode(address: string) {
      calls.push(address);
      return Promise.resolve({ lat, lng, formatted: address });
    },
    optimiseRoute() {
      return Promise.resolve(null);
    },
    eta() {
      return Promise.resolve(null);
    },
    attribution() {
      return 'OpenStreetMap';
    },
    tile() {
      return Promise.resolve({ body: new Uint8Array(), contentType: 'image/png' });
    },
  };
}

const now = new Date('2026-12-04T00:00:00.000Z');

function input(overrides: Partial<RegistrationInput> = {}): RegistrationInput {
  return {
    phone: '+923009998877',
    token: 'reg.923009998877.wamid.1',
    name: 'Ayesha Khan',
    address: 'House 12',
    area: 'DHA',
    lat: '31.48',
    lng: '74.44',
    productId: 'product_1l',
    qtyPerDay: 2,
    slot: 'MORNING',
    startDate: '2026-12-05',
    raw: { name: 'Ayesha Khan' },
    ...overrides,
  };
}

describe('registration', () => {
  it('creates a subscription inside a zone and refuses a start date before the cutoff', async () => {
    const store = new MemoryStore();
    const placed = maps('30.000000', '70.000000');
    const subscribed = await completeRegistration(input(), { store, maps: placed, now });
    expect(subscribed.outcome).toBe('subscribed');
    expect(store.subscriptions).toEqual([
      { phone: '+923009998877', zoneId: 'zone_dha', startDate: '2026-12-05', slot: 'MORNING', qty: 2 },
    ]);
    expect(placed.calls).toEqual([]);
    expect(store.submissions[0]?.payload).toEqual({ name: 'Ayesha Khan' });
    const early = await completeRegistration(input({ token: 'reg.2', startDate: '2026-12-04' }), {
      store,
      maps: placed,
      now,
    });
    expect(early).toMatchObject({ outcome: 'invalid' });
    expect(store.subscriptions).toHaveLength(1);
  });

  it('saves an out-of-zone lead, geocodes when the pin is missing, and does not subscribe twice', async () => {
    const store = new MemoryStore();
    const placed = maps('30.000000', '70.000000');
    const lead = await completeRegistration(input({ lat: undefined, lng: undefined }), { store, maps: placed, now });
    expect(lead).toMatchObject({ outcome: 'out_of_zone' });
    expect(store.leads).toEqual([{ phone: '+923009998877', status: 'OUT_OF_ZONE', name: 'Ayesha Khan' }]);
    expect(store.subscriptions).toHaveLength(0);
    expect(placed.calls).toEqual(['House 12, DHA, Lahore']);
    const again = await completeRegistration(input({ lat: undefined, lng: undefined }), { store, maps: placed, now });
    expect(again).toEqual({ outcome: 'duplicate' });
    expect(store.leads).toHaveLength(1);
  });

  it('rejects a slot the zone does not offer', async () => {
    const store = new MemoryStore([{ ...dha, slots: ['EVENING'] }]);
    const outcome = await completeRegistration(input(), { store, maps: maps('31.48', '74.44'), now });
    expect(outcome).toMatchObject({ outcome: 'invalid' });
    expect(store.subscriptions).toHaveLength(0);
    expect(store.leads).toHaveLength(0);
  });

  it('welcomes an unknown number and confirms a flow reply', async () => {
    const store = new MemoryStore();
    const sent: WhatsAppOutbound[] = [];
    const send = (message: WhatsAppOutbound) => {
      sent.push(message);
      return Promise.resolve({ id: 'wa' });
    };
    const self: SelfStore = {
      changeCutoff: () => Promise.resolve('21:00'),
      subscriber: () => Promise.resolve(null),
      saveSubscriber: () => Promise.resolve(),
      addTicket: () => Promise.resolve(),
      setHandoff: () => Promise.resolve(),
      handoff: () => Promise.resolve('BOT'),
    };
    await handleNewMessages(
      [{ from: '923009998877', id: 'wamid.1', timestamp: 1, body: 'hi' }],
      { store, maps: maps('31.48', '74.44'), send, now, flowId: 'register', self },
    );
    expect(sent.map((message) => message.kind)).toEqual(['text', 'flow']);
    const response = {
      name: 'Ayesha Khan',
      address: 'House 12',
      area: 'DHA',
      latitude: '31.48',
      longitude: '74.44',
      product: 'product_1l',
      qty: '2',
      slot: 'MORNING',
      start_date: '2026-12-05',
    };
    const parsed = parseWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: '923009998877',
                    id: 'wamid.2',
                    timestamp: '1',
                    type: 'interactive',
                    interactive: { type: 'nfm_reply', nfm_reply: { body: 'Sent', response_json: JSON.stringify(response) } },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const flow = parsed.messages[0];
    expect(flow?.flowResponse).toMatchObject({ name: 'Ayesha Khan', latitude: '31.48' });
    await handleNewMessages(parsed.messages, { store, maps: maps('31.48', '74.44'), send, now, flowId: 'register', self });
    expect(store.subscriptions).toHaveLength(1);
    expect(sent.some((message) => message.kind === 'text' && message.body.includes('DHA'))).toBe(true);
  });

  it('opens the register flow on the named screens and returns the next valid date', async () => {
    const flow = JSON.parse(readFileSync(new URL('./flows/register.json', import.meta.url), 'utf8')) as {
      screens: { id: string }[];
    };
    expect(flow.screens.map((screen) => screen.id)).toEqual([
      'NAME',
      'ADDRESS',
      'AREA',
      'PIN',
      'PRODUCT',
      'PLAN',
      'START',
      'SUCCESS',
    ]);
    const store = new MemoryStore();
    const deps = { store, maps: maps('31.48', '74.44'), send: () => Promise.resolve({ id: 'wa' }), now };
    expect(await answerFlow({ action: 'ping' }, deps)).toEqual({ data: { status: 'active' } });
    const saved = await answerFlow(
      {
        action: 'data_exchange',
        screen: 'START',
        flow_token: 'reg.923009994444.proof',
        data: {
          name: 'Ayesha Khan',
          address: 'House 12',
          area: 'DHA',
          latitude: '31.48',
          longitude: '74.44',
          product: 'product_1l',
          qty: '1',
          slot: 'MORNING',
          start_date: '2026-12-05',
        },
      },
      { ...deps, send: () => Promise.reject(new Error('window')) },
    );
    expect(saved).toMatchObject({ screen: 'SUCCESS' });
    expect(store.subscriptions).toHaveLength(1);
    const next = await answerFlow(
      { action: 'data_exchange', screen: 'PLAN', data: { slot: 'MORNING', qty: '1' } },
      deps,
    );
    expect(next).toMatchObject({ screen: 'START', data: { min_date: '2026-12-05' } });
  });
});
