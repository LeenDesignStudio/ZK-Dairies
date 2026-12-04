import en from './en.json';
import ur from './ur.json';

export const messages = { en, ur } as const;
export type Locale = keyof typeof messages;
export type MessageKey = keyof typeof en;

const catalogs: Record<Locale, Record<MessageKey, string>> = { en, ur };

export function t(locale: Locale, key: MessageKey): string {
  return catalogs[locale][key];
}

export function direction(locale: Locale): 'ltr' | 'rtl' {
  return locale === 'ur' ? 'rtl' : 'ltr';
}
