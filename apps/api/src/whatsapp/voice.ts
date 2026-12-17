import { t, type MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';

/** English, Urdu script, or Urdu typed in Latin letters. */
export type Voice = 'en' | 'ur' | 'roman';

/** Every line has an English, an Urdu, and a Roman Urdu wording. */
export type ChatKey = MessageKey extends infer Key ? (Key extends `chat.roman.${infer Rest}` ? Rest : never) : never;

const ROMAN =
  /(?<![\p{L}])(?:nahi|nahin|nai|chahiye|chahye|chahiay|doodh|dudh|kal|aaj|bhai|mein|karo|karna|krdo|dein|haan|han|jee|mujhe|tareekh|tarikh|band|ruk|roko|chalu|shuru|subah|sham|shaam|mera|meri|kitna|hisab|parson|aya|aaya|bhejo|bhej|theek|shukriya)(?![\p{L}])/iu;

export function voiceOf(body: string, language: 'EN' | 'UR'): Voice {
  if (/[\u0600-\u06ff]/.test(body)) {
    return 'ur';
  }
  if (ROMAN.test(body)) {
    return 'roman';
  }
  return language === 'UR' ? 'ur' : 'en';
}

export function say(voice: Voice, key: ChatKey, values: Record<string, string> = {}): string {
  const text = voice === 'roman' ? t('en', `chat.roman.${key}`) : t(voice, `chat.${key}`);
  return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');
}

/** Whole rupees in a chat, unless there is a fraction to show. */
export function rupees(paisa: number, voice: Voice): string {
  return formatPaisa(paisa, voice === 'ur' ? 'ur' : 'en').replace(/\.00$/, '');
}

export function invoiceRef(number: number): string {
  return `INV-${String(number).padStart(4, '0')}`;
}

export function ticketRef(number: number): string {
  return `T-${String(number).padStart(4, '0')}`;
}

export function receiptRef(number: number): string {
  return `RC-${String(number).padStart(4, '0')}`;
}
