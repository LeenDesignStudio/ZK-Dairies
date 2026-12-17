import { z } from 'zod';
import { MAX_WINDOW_DAYS, WINDOW_DAYS } from '../schedule/plan.js';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const line = (max: number) => z.string().trim().max(max);
const phone = line(20).regex(/^(\+?[\d\s-]{7,20})?$/);

export const businessSchema = z.object({
  cutoffMorning: clock,
  cutoffEvening: clock,
  cutoffChanges: clock,
  windowDays: z.number().int().min(1).max(MAX_WINDOW_DAYS),
  billingWeekday: z.number().int().min(0).max(6),
  billingHour: z.number().int().min(0).max(23),
  reminderDays: z
    .array(z.number().int().min(1).max(60))
    .min(1)
    .max(6)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  reminderHour: z.number().int().min(0).max(23),
  statementWeekday: z.number().int().min(-1).max(6),
  quietStart: clock,
  quietEnd: clock,
  bankName: line(80),
  bankTitle: line(120),
  bankIban: line(40).transform((value) => value.toUpperCase()),
  invoiceFooter: line(200),
  supportPhone: phone,
  supportWhatsapp: phone,
});

export type BusinessSettings = z.infer<typeof businessSchema>;

/** The Setting row behind each field, with the value a job falls back to. Bank and contact details start empty. */
export const SETTING_KEYS = {
  cutoffMorning: ['cutoff.morning', '05:00'],
  cutoffEvening: ['cutoff.evening', '14:00'],
  cutoffChanges: ['cutoff.changes', '21:00'],
  windowDays: ['schedule.windowDays', WINDOW_DAYS],
  billingWeekday: ['billing.weekday', 1],
  billingHour: ['billing.hour', 6],
  reminderDays: ['billing.reminderDays', [2, 5, 7]],
  reminderHour: ['billing.reminderHour', 9],
  statementWeekday: ['billing.statementWeekday', 1],
  quietStart: ['notify.quietStart', '21:00'],
  quietEnd: ['notify.quietEnd', '08:00'],
  bankName: ['bank.name', ''],
  bankTitle: ['bank.title', ''],
  bankIban: ['bank.iban', ''],
  invoiceFooter: ['billing.invoiceFooter', ''],
  supportPhone: ['support.phone', ''],
  supportWhatsapp: ['support.whatsapp', ''],
} as const satisfies Record<keyof BusinessSettings, readonly [string, unknown]>;

export function readSettings(rows: readonly { key: string; value: unknown }[]): BusinessSettings {
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const entries = Object.entries(SETTING_KEYS).map(([field, [key, fallback]]) => {
    const shape = businessSchema.shape[field as keyof BusinessSettings];
    const parsed = shape.safeParse(stored.get(key));
    return [field, parsed.success ? parsed.data : fallback];
  });
  return businessSchema.parse(Object.fromEntries(entries));
}

/** Pakistani IBAN: PK, two check digits, four letters, sixteen letters or digits, and the standard mod 97 check. */
export function ibanOk(value: string): boolean {
  const iban = value.replace(/\s/g, '').toUpperCase();
  if (!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(iban)) {
    return false;
  }
  const digits = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  return [...digits].reduce((rest, digit) => (rest * 10 + Number(digit)) % 97, 0) === 1;
}
