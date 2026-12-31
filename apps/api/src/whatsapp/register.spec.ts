import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import { answerFlow } from './flow-exchange.js';
import { handleNewMessages } from './journey.js';
import { parseWebhook, type InboundMessage } from './parse-webhook.js';
import { DuplicateSubmission, addressLine, completeRegistration, daysLabel, firstDeliveryDay, type ProductChoice, type RegistrationInput, type RegistrationStore } from './register.js';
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

const product: ProductChoice = { id: 'product_1l', name: 'Full cream milk', unit: '1L', price: 28_000, active: true };

class MemoryStore implements RegistrationStore {
  readonly subscriptions: { phone: string; zoneId: string; startDate: string; slot: string; qty: number }[] = [];
  readonly leads: { phone: string; status: 'OUT_OF_ZONE'; name: string; wanted: string }[] = [];
  readonly addresses: string[] = [];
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
  saveSubscribed(input: RegistrationInput & { zoneId: string; firstDay: string }): Promise<{ customerId: string; subscriptionId: string }> {
    if (this.submissions.some((row) => row.token === input.token)) {
      return Promise.reject(new DuplicateSubmission());
    }
    this.submissions.push({ token: input.token, payload: input.raw });
    this.subscriptions.push({
      phone: input.phone,
      zoneId: input.zoneId,
      startDate: input.firstDay,
      slot: input.slot,
      qty: input.qtyPerDay,
    });
    this.addresses.push(addressLine(input));
    this.leads.splice(0, this.leads.length, ...this.leads.filter((lead) => lead.phone !== input.phone));
    return Promise.resolve({ customerId: `cus_${input.phone}`, subscriptionId: `sub_${this.subscriptions.length}` });
  }
  saveLead(input: RegistrationInput & { unit: string }): Promise<{ leadId: string }> {
    if (this.submissions.some((row) => row.token === input.token)) {
      return Promise.reject(new DuplicateSubmission());
    }
    this.submissions.push({ token: input.token, payload: input.raw });
    const existing = this.leads.find((lead) => lead.phone === input.phone);
    if (existing) {
      existing.name = input.name;
      return Promise.resolve({ leadId: `lead_${input.phone}` });
    }
    this.leads.push({ phone: input.phone, status: 'OUT_OF_ZONE', name: input.name, wanted: `${input.qtyPerDay} ${input.unit} ${input.slot}` });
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
    searchPlaces() {
      return Promise.resolve([]);
    },
    placeSpot() {
      return Promise.resolve(null);
    },
    addressAt() {
      return Promise.resolve(null);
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
    days: [1, 2, 3, 4, 5, 6, 7],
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
    expect(store.leads).toEqual([{ phone: '+923009998877', status: 'OUT_OF_ZONE', name: 'Ayesha Khan', wanted: '2 1L MORNING' }]);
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

  it('starts on the first chosen weekday and reads the days aloud', () => {
    expect(firstDeliveryDay('2026-12-05', [1, 2, 3, 4, 5])).toBe('2026-12-07');
    expect(firstDeliveryDay('2026-12-07', [1])).toBe('2026-12-07');
    expect([daysLabel([1, 2, 3, 4, 5, 6, 7], 'en'), daysLabel([1, 2, 3, 4, 5], 'en'), daysLabel([5, 1], 'en')]).toEqual(['every day', 'weekdays', 'Mon, Fri']);
  });

  it('3:6 and 3:27 welcome a new number, then send the form', async () => {
    const chat = visitor();
    const hello = await chat.hear({ body: 'hi' });
    expect(hello[0]).toMatchObject({ kind: 'buttons', buttons: [{ id: 'register', title: 'Register' }, { id: 'prices', title: 'Prices and areas' }] });
    const form = await chat.hear({ body: 'Register', replyId: 'register' });
    expect(form).toMatchObject([{ kind: 'flow', cta: 'Register', body: 'Tap below to register.' }]);
    const prices = await chat.hear({ body: 'Prices and areas', replyId: 'prices' });
    expect(prices[0]?.kind === 'buttons' ? prices[0].body : '').toMatch(/Full cream milk 1 L: PKR\s280\n\nWe deliver in: DHA\./);
  });

  it('3:27 carries a shared location into the form and the saved address', async () => {
    const chat = visitor();
    const [form] = await chat.hear({ body: '[location]', location: { lat: '31.480000', lng: '74.440000' } });
    const token = form?.kind === 'flow' ? form.flowToken : '';
    await submit(chat, token, { landmark: 'Near the park', instructions: 'Ring twice' });
    expect(chat.store.subscriptions).toHaveLength(1);
    expect(chat.store.addresses).toEqual(['House 12, DHA (Near the park)']);
  });

  it('3:78 shows the address screen, then the plan screen, and returns a problem on the same screen', async () => {
    const flow = JSON.parse(readFileSync(new URL('./flows/register.json', import.meta.url), 'utf8')) as { screens: { id: string }[] };
    expect(flow.screens.map((screen) => screen.id)).toEqual(['DETAILS', 'PLAN', 'SUCCESS']);
    const chat = visitor();
    expect(await answerFlow({ action: 'ping' }, chat.deps)).toEqual({ data: { status: 'active' } });
    expect(await answerFlow({ action: 'INIT' }, chat.deps)).toMatchObject({ screen: 'DETAILS' });
    const next = await answerFlow({ action: 'data_exchange', screen: 'DETAILS', data: { name: 'Ayesha Khan', address: 'House 12', area: 'DHA' } }, chat.deps);
    expect(next).toMatchObject({ screen: 'PLAN', data: { name: 'Ayesha Khan', min_date: '2026-12-05', products: [{ id: 'product_1l', title: 'Full cream milk 1 L' }] } });
    const none = await submit(chat, 'reg.923009998877.a', { days: 'CUSTOM', custom_days: [] });
    expect(none).toMatchObject({ screen: 'PLAN', data: { error_message: 'Choose at least one day.' } });
    const early = await submit(chat, 'reg.923009998877.a', { start_date: '2026-12-04' });
    expect(early).toMatchObject({ screen: 'PLAN', data: { error_message: 'Choose a start date on or after Sat 5 Dec.' } });
    expect(chat.store.subscriptions).toHaveLength(0);
  });

  it('3:141 confirms the plan in three messages, once', async () => {
    const chat = visitor();
    const fields = { days: 'WEEKDAYS', latitude: '31.48', longitude: '74.44' };
    expect(await submit(chat, 'reg.923009998877.a', fields)).toMatchObject({ screen: 'SUCCESS' });
    expect(chat.sent).toHaveLength(3);
    const second = chat.sent[1];
    expect(second?.kind === 'text' ? second.body : '').toContain("*You're subscribed, Ayesha!*\n*Milk:* 2 × 1 L, weekdays\n*Slot:* morning, 6–9 am\n*Starts:* Mon 7 Dec\n*Address:* House 12, DHA");
    await submit(chat, 'reg.923009998877.a', fields);
    expect(chat.store.subscriptions).toMatchObject([{ startDate: '2026-12-07' }]);
    expect(chat.sent).toHaveLength(3);
    expect(await chat.hear({ body: 'Sent', flowResponse: { flow_token: 'reg.923009998877.a' } })).toEqual([]);
  });

  it('saves the plan even when the chat message cannot be sent', async () => {
    const chat = visitor();
    const deps = { ...chat.deps, send: () => Promise.reject(new Error('window')) };
    const saved = await answerFlow({ action: 'data_exchange', screen: 'PLAN', flow_token: 'reg.923009998877.b', data: { ...answers, latitude: '31.48', longitude: '74.44' } }, deps);
    expect(saved).toMatchObject({ screen: 'SUCCESS' });
    expect(chat.store.subscriptions).toHaveLength(1);
  });

  it('3:172 keeps an out-of-area lead and offers another address', async () => {
    const chat = visitor('30.0', '70.0');
    await submit(chat, 'reg.923009998877.a', { name: 'Bilal Ahmed', area: 'Bahria Town' });
    expect(chat.sent[0]).toMatchObject({ body: "Thanks, Bilal. We don't deliver to *Bahria Town* yet." });
    expect(chat.sent[2]).toMatchObject({ buttons: [{ title: 'Different address' }, { title: 'See our areas' }] });
    expect(chat.store.leads).toMatchObject([{ name: 'Bilal Ahmed', wanted: '2 1L MORNING' }]);
  });

  it('does not let a form answer register someone else', async () => {
    const chat = visitor();
    await chat.hear({ body: 'Sent', flowResponse: { ...answers, latitude: '31.48', longitude: '74.44', flow_token: 'reg.923000000000.a' } });
    expect(chat.store.subscriptions).toMatchObject([{ phone: '+923009998877' }]);
  });

  it('reads a form reply from the webhook', () => {
    const interactive = { type: 'nfm_reply', nfm_reply: { body: 'Sent', response_json: JSON.stringify(answers) } };
    const parsed = parseWebhook({ entry: [{ changes: [{ value: { messages: [{ from: '923009998877', id: 'wamid.2', timestamp: '1', type: 'interactive', interactive }] } }] }] });
    expect(parsed.messages[0]?.flowResponse).toMatchObject({ name: 'Ayesha Khan', slot: 'MORNING' });
  });
});

const answers = { name: 'Ayesha Khan', address: 'House 12', area: 'DHA', product: 'product_1l', qty: '2', slot: 'MORNING', days: 'EVERY', start_date: '2026-12-05' };

type Visitor = ReturnType<typeof visitor>;

function submit(chat: Visitor, token: string, fields: Record<string, unknown>): Promise<unknown> {
  return answerFlow({ action: 'data_exchange', screen: 'PLAN', flow_token: token, data: { ...answers, ...fields } }, chat.deps);
}

/** Someone with no account, writing to the bot. */
function visitor(lat = '31.48', lng = '74.44') {
  const store = new MemoryStore();
  const sent: WhatsAppOutbound[] = [];
  const send = (message: WhatsAppOutbound) => {
    sent.push(message);
    return Promise.resolve({ id: 'wa' });
  };
  const deps = { store, maps: maps(lat, lng), send, now };
  const self: SelfStore = {
    changeCutoff: () => Promise.resolve('21:00'),
    account: () => Promise.resolve(null),
    savePlan: () => Promise.resolve(),
    openTicket: () => Promise.resolve({ number: 1, created: true }),
    saveCancelReason: () => Promise.resolve(),
    setHandoff: () => Promise.resolve(),
    handoff: () => Promise.resolve('BOT'),
    recent: () => Promise.resolve({ lastOutbound: null, previousInbound: null }),
    arrival: () => Promise.resolve(null),
    invoiceLink: () => Promise.resolve(null),
    attachProof: () => Promise.resolve(),
  };
  let count = 0;
  const hear = async (message: Partial<InboundMessage>): Promise<WhatsAppOutbound[]> => {
    count += 1;
    const before = sent.length;
    await handleNewMessages([{ from: '923009998877', id: `wamid.${count}`, timestamp: 1, body: '', ...message }], { ...deps, flowId: 'register', self });
    return sent.slice(before);
  };
  return { store, sent, deps, hear };
}
