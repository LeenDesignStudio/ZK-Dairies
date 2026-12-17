import type { Locale } from '@zk/i18n';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';
import { deviceStore } from './store';

const KEY = 'zk.customer.locale';

const LocaleContext = createContext<{ locale: Locale; setLocale: (next: Locale) => void }>({
  locale: 'en',
  setLocale: () => undefined,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, show] = useState<Locale | null>(null);

  useEffect(() => {
    void deviceStore()
      .get(KEY)
      .then((stored) => show(stored === 'ur' ? 'ur' : 'en'))
      .catch(() => show('en'));
  }, []);

  useEffect(() => {
    if (!locale) {
      return;
    }
    const rtl = locale === 'ur';
    I18nManager.allowRTL(true);
    if (I18nManager.isRTL !== rtl) {
      I18nManager.forceRTL(rtl);
    }
  }, [locale]);

  const setLocale = (next: Locale) => {
    show(next);
    void deviceStore().set(KEY, next);
  };

  return locale ? <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider> : null;
}

export function useLocale(): { locale: Locale; setLocale: (next: Locale) => void } {
  return useContext(LocaleContext);
}
