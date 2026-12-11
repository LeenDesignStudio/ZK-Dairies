import { direction, type Locale } from '@zk/i18n';

export function textAlignFor(locale: Locale): 'left' | 'right' {
  return direction(locale) === 'rtl' ? 'right' : 'left';
}
