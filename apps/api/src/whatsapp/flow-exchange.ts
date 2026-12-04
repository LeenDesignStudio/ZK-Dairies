import { t, type Locale } from '@zk/i18n';
import type { MapsProvider, WhatsAppOutbound } from '../providers/types.js';
import { earliestStartDate } from './cutoff.js';
import { notifyOutcome, phoneFromToken, answersFrom, slotFrom } from './journey.js';
import { completeRegistration, type RegistrationStore } from './register.js';

type Sender = (input: WhatsAppOutbound) => Promise<unknown>;

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function text(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === 'string' ? value.trim() : '';
}

function localeOf(language: 'EN' | 'UR'): Locale {
  return language === 'UR' ? 'ur' : 'en';
}

export async function answerFlow(
  payload: unknown,
  deps: { store: RegistrationStore; maps: MapsProvider; send: Sender; now: Date },
): Promise<unknown> {
  const request = record(payload);
  const action = request && typeof request.action === 'string' ? request.action : '';
  if (action === 'ping') {
    return { data: { status: 'active' } };
  }
  if (action === 'INIT' || action === 'BACK' || action.length === 0) {
    return { screen: 'NAME', data: {} };
  }
  const data = record(request?.data) ?? {};
  const screen = typeof request?.screen === 'string' ? request.screen : '';
  const token = typeof request?.flow_token === 'string' ? request.flow_token : '';
  const carried = {
    name: text(data, 'name'),
    address: text(data, 'address'),
    area: text(data, 'area'),
    latitude: text(data, 'latitude'),
    longitude: text(data, 'longitude'),
    product: text(data, 'product'),
    qty: text(data, 'qty'),
    slot: text(data, 'slot'),
  };
  if (screen === 'PIN') {
    const products = await deps.store.products();
    return {
      screen: 'PRODUCT',
      data: {
        ...carried,
        products: products.filter((item) => item.active).map((item) => ({ id: item.id, title: `${item.name} ${item.unit}` })),
      },
    };
  }
  if (screen === 'PLAN') {
    const slot = slotFrom(text(data, 'slot'));
    if (!slot) {
      return { screen: 'PLAN', data: { ...carried, error_message: t('en', 'whatsapp.register.slot') } };
    }
    const minDate = earliestStartDate(deps.now, await deps.store.cutoff(slot));
    return { screen: 'START', data: { ...carried, slot, min_date: minDate, error_message: '' } };
  }
  if (screen !== 'START') {
    return { screen: 'NAME', data: {} };
  }
  const phone = phoneFromToken(token);
  if (!phone) {
    return { screen: 'START', data: { error_message: t('en', 'whatsapp.register.details') } };
  }
  const locale = localeOf(await deps.store.language(phone));
  const answers = answersFrom({ ...data, flow_token: token }, phone, token);
  if (!answers) {
    return { screen: 'START', data: { error_message: t(locale, 'whatsapp.register.details') } };
  }
  const outcome = await completeRegistration(answers, deps);
  if (outcome.outcome === 'invalid') {
    return { screen: 'START', data: { ...carried, error_message: outcome.message } };
  }
  try {
    await notifyOutcome(outcome, phone, answers.name, locale, deps.send, 'flow');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Registration reply failed: ${message}`);
  }
  return {
    screen: 'SUCCESS',
    data: { extension_message_response: { params: { flow_token: token } } },
  };
}
