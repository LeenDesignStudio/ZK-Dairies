import { z } from 'zod';
import type { SlotName } from './plan.js';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const span = z.object({ from: clock, to: clock }).refine((value) => value.from < value.to, 'The slot ends before it starts');

export const slotSettingsSchema = z.object({
  morning: span,
  evening: span,
  /** Off means nothing runs on a Sunday. */
  sundays: z.boolean(),
  /** On means the days in the holiday list are delivered as usual. */
  holidays: z.boolean(),
});

export type SlotSettings = z.infer<typeof slotSettingsSchema>;
export type SlotHours = Pick<SlotSettings, 'morning' | 'evening'>;

export const SLOT_SETTING = 'delivery.slots';
export const DEFAULT_SLOTS: SlotSettings = {
  morning: { from: '06:00', to: '09:00' },
  evening: { from: '17:00', to: '20:00' },
  sundays: true,
  holidays: false,
};

export function readSlots(value: unknown): SlotSettings {
  const parsed = slotSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_SLOTS;
}

export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

function clockText(time: string): { text: string; half: 'am' | 'pm' } {
  const hour = Number(time.slice(0, 2));
  const minutes = time.slice(3);
  return { text: `${hour % 12 || 12}${minutes === '00' ? '' : `:${minutes}`}`, half: hour < 12 ? 'am' : 'pm' };
}

/** "6–9 am", "5–8 pm", or "11 am–2 pm". Urdu names the half of the day in its own words, so there it is only the hours. */
export function hoursText(hours: SlotHours, slot: SlotName, voice: 'en' | 'ur' | 'roman' = 'en'): string {
  const range = slot === 'EVENING' ? hours.evening : hours.morning;
  const from = clockText(range.from);
  const to = clockText(range.to);
  if (voice !== 'en') {
    return voice === 'ur' ? `${from.text} سے ${to.text}` : `${from.text}–${to.text}`;
  }
  return from.half === to.half ? `${from.text}–${to.text} ${to.half}` : `${from.text} ${from.half}–${to.text} ${to.half}`;
}
