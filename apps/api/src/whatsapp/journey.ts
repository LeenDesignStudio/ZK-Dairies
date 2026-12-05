import { t, type Locale } from '@zk/i18n';
import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import type { InboundMessage } from './parse-webhook.js';
import { normalizePhone } from './phone.js';
import { completeRegistration, confirmationBody, type RegistrationInput, type RegistrationOutcome, type RegistrationStore, type SlotName } from './register.js';
import { serveSubscriber, type SelfStore } from './self-service.js';

export function flowToken(phone: string, messageId: string): string {
  return `reg.${normalizePhone(phone).replaceAll('+', '')}.${messageId}`;
}

export function phoneFromToken(token: string): string | null {
  const match = /^reg\.(\d+)\.(.+)$/.exec(token);
  const digits = match?.[1];
  if (!digits) {
    return null;
  }
  return `+${digits}`;
}

function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return typeof value === 'string' ? value.trim() : '';
}

function localeOf(language: 'EN' | 'UR'): Locale {
  return language === 'UR' ? 'ur' : 'en';
}

export function answersFrom(
  data: Record<string, unknown>,
  phone: string,
  token: string,
): RegistrationInput | null {
  const slot = text(data.slot);
  const qty = Number(text(data.qty));
  if (slot !== 'MORNING' && slot !== 'EVENING') {
    return null;
  }
  const parsed: RegistrationInput = {
    phone,
    token,
    name: text(data.name),
    address: text(data.address),
    area: text(data.area),
    productId: text(data.product),
    qtyPerDay: qty,
    slot,
    startDate: text(data.start_date),
    raw: data,
  };
  const lat = text(data.latitude);
  const lng = text(data.longitude);
  if (lat.length > 0) {
    parsed.lat = lat;
  }
  if (lng.length > 0) {
    parsed.lng = lng;
  }
  return parsed;
}

type Sender = (input: WhatsAppOutbound) => Promise<unknown>;

export async function notifyOutcome(
  outcome: RegistrationOutcome,
  phone: string,
  name: string,
  locale: Locale,
  send: Sender,
  channel: 'flow' | 'webhook',
): Promise<void> {
  if (outcome.outcome === 'subscribed') {
    await send({ kind: 'text', to: phone, body: confirmationBody(outcome, locale) });
    return;
  }
  if (outcome.outcome === 'out_of_zone') {
    await send({
      kind: 'text',
      to: phone,
      body: t(locale, 'whatsapp.register.outOfZone').replaceAll('{name}', name),
    });
    return;
  }
  if (channel === 'webhook' && outcome.outcome === 'invalid') {
    await send({ kind: 'text', to: phone, body: outcome.message });
  }
}

export async function handleNewMessages(
  messages: readonly InboundMessage[],
  deps: {
    store: RegistrationStore;
    maps: MapsProvider;
    send: Sender;
    now: Date;
    flowId: string;
    self: SelfStore;
  },
): Promise<void> {
  for (const message of messages) {
    const phone = normalizePhone(message.from);
    const locale = localeOf(await deps.store.language(phone));
    if (await deps.self.subscriber(phone)) {
      await serveSubscriber(message, phone, locale, { store: deps.self, send: deps.send, now: deps.now });
      continue;
    }
    if (message.flowResponse !== undefined && typeof message.flowResponse === 'object' && message.flowResponse !== null) {
      const token = flowToken(phone, message.id);
      const answers = answersFrom(message.flowResponse as Record<string, unknown>, phone, token);
      const outcome = answers
        ? await completeRegistration(answers, deps)
        : { outcome: 'invalid' as const, message: t(locale, 'whatsapp.register.details') };
      await notifyOutcome(outcome, phone, answers?.name ?? '', locale, deps.send, 'webhook');
      continue;
    }
    await deps.send({ kind: 'text', to: phone, body: t(locale, 'whatsapp.register.welcome') });
    await deps.send({
      kind: 'flow',
      to: phone,
      body: t(locale, 'whatsapp.register.flowBody'),
      flowId: deps.flowId,
      flowToken: flowToken(phone, message.id),
      cta: t(locale, 'whatsapp.register.cta'),
    });
  }
}

export function slotFrom(value: string): SlotName | null {
  return value === 'MORNING' || value === 'EVENING' ? value : null;
}
