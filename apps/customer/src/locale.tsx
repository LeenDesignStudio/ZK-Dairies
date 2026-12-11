import type { Locale } from '@zk/i18n';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';
import { deviceStore } from './store';

const KEY = 'zk.customer.locale';

const LocaleContext = createContext<{ locale: Locale; toggle: () => void }>({
  locale: 'en',
  toggle: () => undefined,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>('en');

  useEffect(() => {
    void deviceStore()
      .get(KEY)
      .then((stored) => {
        if (stored === 'ur' || stored === 'en') {
          setLocale(stored);
        }
      });
  }, []);

  useEffect(() => {
    const rtl = locale === 'ur';
    I18nManager.allowRTL(true);
    if (I18nManager.isRTL !== rtl) {
      I18nManager.forceRTL(rtl);
    }
  }, [locale]);

  const toggle = () => {
    const next: Locale = locale === 'en' ? 'ur' : 'en';
    setLocale(next);
    void deviceStore().set(KEY, next);
  };

  return <LocaleContext.Provider value={{ locale, toggle }}>{children}</LocaleContext.Provider>;
}

export function useLocale(): { locale: Locale; toggle: () => void } {
  return useContext(LocaleContext);
}
