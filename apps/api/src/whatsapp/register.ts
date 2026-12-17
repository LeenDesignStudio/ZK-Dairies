import { isoWeekday } from '../schedule/plan.js';
import { DEFAULT_SLOTS, hoursText, type SlotHours } from '../schedule/slots.js';
import type { MapsProvider } from '../providers/types.js';
import { addIsoDays, earliestStartDate, startDateAllowed } from './cutoff.js';
import { dayLabel } from './dates.js';
import { unitLabel } from './plan-change.js';
import { say, type Voice } from './voice.js';
import { zoneForPoint, type ZoneShape } from './zone.js';

export type SlotName = 'MORNING' | 'EVENING';

export type ProductChoice = {
  id: string;
  name: string;
  unit: string;
  price: number;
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
  /** ISO weekdays, 1 is Monday. */
  days: number[];
  landmark?: string;
  instructions?: string;
  raw: Record<string, unknown>;
};

export type Subscribed = {
  outcome: 'subscribed';
  customerId: string;
  subscriptionId: string;
  zoneName: string;
  product: string;
  unit: string;
  qtyPerDay: number;
  slot: SlotName;
  startDate: string;
  days: number[];
  name: string;
  address: string;
  area: string;
  hours?: SlotHours;
};

export type RegistrationOutcome =
  | Subscribed
  | { outcome: 'out_of_zone'; leadId: string; name: string; area: string }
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
  saveSubscribed(input: RegistrationInput & { zoneId: string; lat: string; lng: string; firstDay: string }): Promise<{
    customerId: string;
    subscriptionId: string;
    hours?: SlotHours;
  }>;
  saveLead(input: RegistrationInput & { lat: string; lng: string; unit: string }): Promise<{ leadId: string }>;
  noteSeen(input: { phone: string; token: string; raw: Record<string, unknown> }): Promise<void>;
}

function voiceFor(language: 'EN' | 'UR'): Voice {
  return language === 'UR' ? 'ur' : 'en';
}

/** One line a rider can read: the house, the area when it is not already there, and the landmark. */
export function addressLine(input: Pick<RegistrationInput, 'address' | 'area' | 'landmark'>): string {
  const base = input.address.toLowerCase().includes(input.area.toLowerCase()) ? input.address : `${input.address}, ${input.area}`;
  return input.landmark ? `${base} (${input.landmark})` : base;
}

/** The first chosen weekday on or after the start date. */
export function firstDeliveryDay(startDate: string, days: readonly number[]): string {
  for (let step = 0; step < 7; step += 1) {
    const date = addIsoDays(startDate, step);
    if (days.includes(isoWeekday(date))) {
      return date;
    }
  }
  return startDate;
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
  const voice = voiceFor(language);
  if (await deps.store.submissionExists(input.token)) {
    return { outcome: 'duplicate' };
  }
  if (input.name.length === 0 || input.address.length === 0 || input.area.length === 0) {
    return { outcome: 'invalid', message: say(voice, 'register.details') };
  }
  if (!Number.isInteger(input.qtyPerDay) || input.qtyPerDay < 1 || input.qtyPerDay > 10) {
    return { outcome: 'invalid', message: say(voice, 'qty.limit') };
  }
  const product = (await deps.store.products()).find((item) => item.id === input.productId && item.active);
  if (!product) {
    return { outcome: 'invalid', message: say(voice, 'register.product') };
  }
  if (input.days.length === 0) {
    return { outcome: 'invalid', message: say(voice, 'register.days') };
  }
  const earliest = earliestStartDate(deps.now, await deps.store.cutoff(input.slot));
  if (!startDateAllowed(input.startDate, earliest)) {
    return { outcome: 'invalid', message: say(voice, 'register.date', { date: dayLabel(earliest, voice) }) };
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
      const lead = await deps.store.saveLead({ ...placed, unit: product.unit });
      return { outcome: 'out_of_zone', leadId: lead.leadId, name: input.name, area: input.area };
    }
    if (!zone.slots.includes(input.slot)) {
      return { outcome: 'invalid', message: say(voice, 'register.slot') };
    }
    const firstDay = firstDeliveryDay(input.startDate, input.days);
    const saved = await deps.store.saveSubscribed({ ...placed, zoneId: zone.id, firstDay });
    return {
      outcome: 'subscribed',
      customerId: saved.customerId,
      subscriptionId: saved.subscriptionId,
      zoneName: zone.name,
      product: product.name,
      unit: product.unit,
      qtyPerDay: input.qtyPerDay,
      slot: input.slot,
      startDate: firstDay,
      days: input.days,
      name: input.name,
      address: addressLine(input),
      area: input.area,
      ...(saved.hours ? { hours: saved.hours } : {}),
    };
  } catch (error) {
    if (error instanceof DuplicateSubmission) {
      return { outcome: 'duplicate' };
    }
    throw error;
  }
}

const WEEKDAYS = [1, 2, 3, 4, 5];

export function daysLabel(days: readonly number[], voice: Voice): string {
  if (days.length === 7) {
    return say(voice, 'days.every');
  }
  if (days.length === 5 && WEEKDAYS.every((day) => days.includes(day))) {
    return say(voice, 'days.weekdays');
  }
  // 5 January 2026 is a Monday.
  const locale = voice === 'ur' ? 'ur-PK' : 'en-GB';
  const name = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  return [...days].sort((a, b) => a - b).map((day) => name.format(new Date(Date.UTC(2026, 0, 4 + day)))).join(', ');
}

export function confirmationBody(outcome: Subscribed, voice: Voice): string {
  return say(voice, 'register.done', {
    name: outcome.name.split(/\s+/)[0] ?? outcome.name,
    plan: `${outcome.qtyPerDay} × ${unitLabel(outcome.unit)}`,
    days: daysLabel(outcome.days, voice),
    slot: say(voice, outcome.slot === 'MORNING' ? 'slot.morningHours' : 'slot.eveningHours', { hours: hoursText(outcome.hours ?? DEFAULT_SLOTS, outcome.slot, voice) }),
    date: dayLabel(outcome.startDate, voice),
    address: outcome.address,
  });
}
