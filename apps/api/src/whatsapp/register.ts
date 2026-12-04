import { t, type Locale } from '@zk/i18n';
import type { MapsProvider } from '../providers/types.js';
import { earliestStartDate, startDateAllowed } from './cutoff.js';
import { zoneForPoint, type ZoneShape } from './zone.js';

export type SlotName = 'MORNING' | 'EVENING';

export type ProductChoice = {
  id: string;
  name: string;
  unit: string;
  active: boolean;
};

export type RegistrationInput = {
  phone: string;
  token: string;
  name: string;
  address: string;
  area: string;
  lat?: string;
  lng?: string;
  productId: string;
  qtyPerDay: number;
  slot: SlotName;
  startDate: string;
  raw: Record<string, unknown>;
};

export type Subscribed = {
  outcome: 'subscribed';
  customerId: string;
  subscriptionId: string;
  zoneName: string;
  productLabel: string;
  qtyPerDay: number;
  slot: SlotName;
  startDate: string;
};

export type RegistrationOutcome =
  | Subscribed
  | { outcome: 'out_of_zone'; leadId: string }
  | { outcome: 'duplicate' }
  | { outcome: 'invalid'; message: string };

export class DuplicateSubmission extends Error {
  constructor() {
    super('duplicate');
    this.name = 'DuplicateSubmission';
  }
}

export interface RegistrationStore {
  zones(): Promise<ZoneShape[]>;
  products(): Promise<ProductChoice[]>;
  cutoff(slot: SlotName): Promise<string>;
  hasSubscription(phone: string): Promise<boolean>;
  submissionExists(token: string): Promise<boolean>;
  language(phone: string): Promise<'EN' | 'UR'>;
  saveSubscribed(input: RegistrationInput & { zoneId: string; lat: string; lng: string }): Promise<{
    customerId: string;
    subscriptionId: string;
  }>;
  saveLead(input: RegistrationInput & { lat: string; lng: string }): Promise<{ leadId: string }>;
  noteSeen(input: { phone: string; token: string; raw: Record<string, unknown> }): Promise<void>;
}

function localeOf(language: 'EN' | 'UR'): Locale {
  return language === 'UR' ? 'ur' : 'en';
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

function pointOf(lat: string | undefined, lng: string | undefined): { lat: number; lng: number } | null {
  if (lat === undefined || lng === undefined || lat.length === 0 || lng.length === 0) {
    return null;
  }
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }
  return { lat: latitude, lng: longitude };
}

export async function completeRegistration(
  input: RegistrationInput,
  deps: { store: RegistrationStore; maps: MapsProvider; now: Date },
): Promise<RegistrationOutcome> {
  const language = await deps.store.language(input.phone);
  const locale = localeOf(language);
  if (await deps.store.submissionExists(input.token)) {
    return { outcome: 'duplicate' };
  }
  if (input.name.length === 0 || input.address.length === 0 || input.area.length === 0) {
    return { outcome: 'invalid', message: t(locale, 'whatsapp.register.details') };
  }
  if (!Number.isInteger(input.qtyPerDay) || input.qtyPerDay < 1 || input.qtyPerDay > 10) {
    return { outcome: 'invalid', message: t(locale, 'whatsapp.register.qty') };
  }
  const product = (await deps.store.products()).find((item) => item.id === input.productId && item.active);
  if (!product) {
    return { outcome: 'invalid', message: t(locale, 'whatsapp.register.product') };
  }
  const earliest = earliestStartDate(deps.now, await deps.store.cutoff(input.slot));
  if (!startDateAllowed(input.startDate, earliest)) {
    return { outcome: 'invalid', message: fill(t(locale, 'whatsapp.register.date'), { date: earliest }) };
  }
  if (await deps.store.hasSubscription(input.phone)) {
    try {
      await deps.store.noteSeen({ phone: input.phone, token: input.token, raw: input.raw });
    } catch (error) {
      if (!(error instanceof DuplicateSubmission)) {
        throw error;
      }
    }
    return { outcome: 'duplicate' };
  }

  const pin = pointOf(input.lat, input.lng);
  const located = pin ?? (await deps.maps.geocode(`${input.address}, ${input.area}, Lahore`));
  const lat = Number(located.lat);
  const lng = Number(located.lng);
  const zone = zoneForPoint(await deps.store.zones(), lat, lng);
  const placed = { ...input, lat: lat.toFixed(6), lng: lng.toFixed(6) };
  try {
    if (!zone) {
      const lead = await deps.store.saveLead(placed);
      return { outcome: 'out_of_zone', leadId: lead.leadId };
    }
    if (!zone.slots.includes(input.slot)) {
      return { outcome: 'invalid', message: t(locale, 'whatsapp.register.slot') };
    }
    const saved = await deps.store.saveSubscribed({ ...placed, zoneId: zone.id });
    return {
      outcome: 'subscribed',
      customerId: saved.customerId,
      subscriptionId: saved.subscriptionId,
      zoneName: zone.name,
      productLabel: `${product.name} ${product.unit}`,
      qtyPerDay: input.qtyPerDay,
      slot: input.slot,
      startDate: input.startDate,
    };
  } catch (error) {
    if (error instanceof DuplicateSubmission) {
      return { outcome: 'duplicate' };
    }
    throw error;
  }
}

export function confirmationBody(outcome: Subscribed, locale: Locale): string {
  return fill(t(locale, 'whatsapp.register.confirmed'), {
    zone: outcome.zoneName,
    product: outcome.productLabel,
    qty: String(outcome.qtyPerDay),
    slot: t(locale, outcome.slot === 'MORNING' ? 'whatsapp.slot.morning' : 'whatsapp.slot.evening'),
    date: outcome.startDate,
  });
}
