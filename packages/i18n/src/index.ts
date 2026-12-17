import baseEn from './en.json';
import baseUr from './ur.json';
import customerEn from './customer.en.json';
import customerUr from './customer.ur.json';
import riderEn from './rider.en.json';
import riderUr from './rider.ur.json';
import deskEn from './desk.en.json';
import deskUr from './desk.ur.json';
import opsEn from './ops.en.json';
import opsUr from './ops.ur.json';
import chatEn from './chat.en.json';
import chatUr from './chat.ur.json';

// One file per surface, so screens for different apps can change side by side.
const en = { ...baseEn, ...customerEn, ...riderEn, ...deskEn, ...opsEn, ...chatEn };
const ur = { ...baseUr, ...customerUr, ...riderUr, ...deskUr, ...opsUr, ...chatUr };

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
