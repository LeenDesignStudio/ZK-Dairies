import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import { act, readText, decode } from './intent.js';
import type { InboundMessage } from './parse-webhook.js';
import { normalizePhone } from './phone.js';
import { unitLabel } from './plan-change.js';
import { completeRegistration, confirmationBody, type RegistrationInput, type RegistrationOutcome, type RegistrationStore, type SlotName } from './register.js';
import { firstName, servedBySelf, serveAccount, type SelfStore } from './self-service.js';
import { Talk } from './talk.js';
import { rupees, voiceOf, type Voice } from './voice.js';

type Point = { lat: string; lng: string };

/** The form token names the phone, the message, and a shared pin when there is one. */
export function flowToken(phone: string, messageId: string, pin?: Point): string {
  return `reg.${normalizePhone(phone).replaceAll('+', '')}.${messageId}${pin ? `~${pin.lat},${pin.lng}` : ''}`;
}

export function phoneFromToken(token: string): string | null {
  const match = /^reg\.(\d+)\.(.+)$/.exec(token);
  const digits = match?.[1];
  if (!digits) {
    return null;
  }
  return `+${digits}`;
}

function pinFromToken(token: string): Point | null {
  const match = /~(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)$/.exec(token);
  return match?.[1] && match[2] ? { lat: match[1], lng: match[2] } : null;
}

function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return typeof value === 'string' ? value.trim() : '';
}

/** Every day, weekdays, or the days ticked under Custom. */
function daysFrom(data: Record<string, unknown>): number[] {
  const choice = text(data.days);
  if (choice === 'WEEKDAYS') {
    return [1, 2, 3, 4, 5];
  }
  if (choice !== 'CUSTOM') {
    return [1, 2, 3, 4, 5, 6, 7];
  }
  const picked = Array.isArray(data.custom_days) ? data.custom_days : text(data.custom_days).split(',');
  const days = picked.map((item) => Number(text(item))).filter((item) => Number.isInteger(item) && item >= 1 && item <= 7);
  return [...new Set(days)].sort((a, b) => a - b);
}

export function answersFrom(data: Record<string, unknown>, phone: string, token: string): RegistrationInput | null {
  const slot = slotFrom(text(data.slot));
  if (!slot) {
    return null;
  }
  const parsed: RegistrationInput = {
    phone,
    token,
    name: text(data.name),
    address: text(data.address),
    area: text(data.area),
    productId: text(data.product),
    qtyPerDay: Number(text(data.qty)),
    slot,
    startDate: text(data.start_date),
    days: daysFrom(data),
    raw: data,
  };
  const landmark = text(data.landmark);
  const instructions = text(data.instructions);
  const pin = pinFromToken(token);
  const lat = text(data.latitude) || pin?.lat;
  const lng = text(data.longitude) || pin?.lng;
  return {
    ...parsed,
    ...(landmark ? { landmark } : {}),
    ...(instructions ? { instructions } : {}),
    ...(lat ? { lat } : {}),
    ...(lng ? { lng } : {}),
  };
}

type Sender = (input: WhatsAppOutbound) => Promise<unknown>;

type JourneyDeps = {
  store: RegistrationStore;
  maps: MapsProvider;
  send: Sender;
  now: Date;
  flowId: string;
  self: SelfStore;
  /** Keep a payment picture and return where it is stored. */
  proof?: (message: InboundMessage) => Promise<string | null>;
};

export async function notifyOutcome(
  outcome: RegistrationOutcome,
  phone: string,
  voice: Voice,
  send: Sender,
  channel: 'flow' | 'webhook',
): Promise<void> {
  const talk = new Talk(phone, voice);
  if (outcome.outcome === 'subscribed') {
    await send(talk.text('register.inZone', { area: outcome.area }));
    await send({ kind: 'text', to: phone, body: confirmationBody(outcome, voice) });
    await send(talk.more());
    return;
  }
  if (outcome.outcome === 'out_of_zone') {
    await send(talk.text('register.outOfZone', { name: firstName(outcome.name), area: outcome.area }));
    await send(talk.text('register.saved'));
    await send(
      talk.ask(talk.say('register.elsewhere'), [
        { action: act('register'), key: 'register.otherAddress' },
        { action: act('areas'), key: 'register.areas' },
      ]),
    );
    return;
  }
  if (channel === 'webhook' && outcome.outcome === 'invalid') {
    await send({ kind: 'text', to: phone, body: outcome.message });
  }
}

function registerForm(talk: Talk, messageId: string, flowId: string, pin?: Point): WhatsAppOutbound {
  return {
    kind: 'flow',
    to: talk.to,
    body: talk.say(pin ? 'register.pin' : 'register.tap'),
    flowId,
    flowToken: flowToken(talk.to, messageId, pin),
    cta: talk.say('register.cta'),
  };
}

async function pricesAndAreas(talk: Talk, store: RegistrationStore, prices: boolean, customer = false): Promise<WhatsAppOutbound> {
  const [products, zones] = await Promise.all([store.products(), store.zones()]);
  const areas = zones.filter((zone) => zone.active).map((zone) => zone.name).sort((a, b) => a.localeCompare(b));
  const lines = prices
    ? [talk.say('prices.title'), ...products.filter((row) => row.active).map((row) => `${row.name} ${unitLabel(row.unit)}: ${rupees(row.price, talk.voice)}`), '']
    : [];
  const body = [...lines, talk.say('areas.title', { areas: areas.join(', ') })].join('\n');
  return talk.ask(body, [customer ? { action: act('menu'), key: 'button.menu' } : { action: act('register'), key: 'register.cta' }]);
}

async function serveVisitor(message: InboundMessage, phone: string, talk: Talk, deps: JourneyDeps): Promise<void> {
  if (message.flowResponse !== undefined && typeof message.flowResponse === 'object' && message.flowResponse !== null) {
    const response = message.flowResponse as Record<string, unknown>;
    const given = text(response.flow_token);
    // The form is handled by the data endpoint, so its closing note carries a token and no answers.
    if (given && !('slot' in response)) {
      return;
    }
    const token = phoneFromToken(given) === phone ? given : flowToken(phone, message.id);
    const answers = answersFrom(response, phone, token);
    const outcome = answers ? await completeRegistration(answers, deps) : { outcome: 'invalid' as const, message: talk.say('register.details') };
    await notifyOutcome(outcome, phone, talk.voice, deps.send, 'webhook');
    return;
  }
  if (message.location) {
    await deps.send(registerForm(talk, message.id, deps.flowId, message.location));
    return;
  }
  const action = message.replyId ? decode(message.replyId)?.action : readText(message.body, { today: '2000-01-01', prompt: null, unitMl: null });
  if (action?.name === 'register') {
    await deps.send(registerForm(talk, message.id, deps.flowId));
    return;
  }
  if (action?.name === 'prices' || action?.name === 'areas') {
    await deps.send(await pricesAndAreas(talk, deps.store, action.name === 'prices'));
    return;
  }
  await deps.send(
    talk.ask(talk.say('register.welcome'), [
      { action: act('register'), key: 'register.cta' },
      { action: act('prices'), key: 'register.prices' },
    ]),
  );
}

export async function handleNewMessages(messages: readonly InboundMessage[], deps: JourneyDeps): Promise<void> {
  for (const message of messages) {
    const phone = normalizePhone(message.from);
    const proofKey = deps.proof ? await deps.proof(message) : null;
    const account = await deps.self.account(phone);
    const asked = message.body && !message.replyId ? readText(message.body, { today: '2000-01-01', prompt: null, unitMl: null }).name : null;
    if (servedBySelf(account, message)) {
      if ((asked === 'prices' || asked === 'areas') && (await deps.self.handoff(phone)) !== 'HUMAN') {
        await deps.send(await pricesAndAreas(new Talk(phone, voiceOf(message.body, account.language === 'UR' ? 'UR' : 'EN')), deps.store, asked === 'prices', true));
        continue;
      }
      await serveAccount(message, phone, account, { store: deps.self, send: deps.send, now: deps.now, proofKey });
      continue;
    }
    if ((await deps.self.handoff(phone)) === 'HUMAN') {
      continue;
    }
    const language = await deps.store.language(phone);
    const tapped = message.replyId ? decode(message.replyId) : null;
    await serveVisitor(message, phone, new Talk(phone, tapped?.roman ? 'roman' : voiceOf(message.body, language)), deps);
  }
}

export function slotFrom(value: string): SlotName | null {
  return value === 'MORNING' || value === 'EVENING' ? value : null;
}
