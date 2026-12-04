const en = {
  'admin.eyebrow': 'ZK Premier Dairies',
  'admin.title': 'Operations dashboard',
  'admin.subtitle': 'Staff tools for subscriptions, dispatch and billing.',
  'admin.openHealth': 'API health',
} as const;

const ur: Record<keyof typeof en, string> = {
  'admin.eyebrow': 'زیڈ کے پریمیر ڈیری',
  'admin.title': 'آپریشنز ڈیش بورڈ',
  'admin.subtitle': 'سبسکرپشن، ڈسپیچ اور بلنگ کے لیے اسٹاف کے اوزار۔',
  'admin.openHealth': 'اے پی آئی کی صحت',
};

export const messages = { en, ur } as const;
export type Locale = keyof typeof messages;
export type MessageKey = keyof typeof en;

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}
