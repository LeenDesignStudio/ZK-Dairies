'use client';

import { direction, t, type Locale, type MessageKey } from '@zk/i18n';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'zk-locale';

type LocaleApi = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
};

const LocaleContext = createContext<LocaleApi | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ur' || stored === 'en') {
      setLocaleState(stored);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction(locale);
  }, [locale]);

  const api = useMemo<LocaleApi>(
    () => ({
      locale,
      setLocale: (next) => {
        setLocaleState(next);
        window.localStorage.setItem(STORAGE_KEY, next);
      },
      t: (key) => t(locale, key),
    }),
    [locale],
  );

  return <LocaleContext.Provider value={api}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleApi {
  const value = useContext(LocaleContext);
  if (!value) {
    throw new Error('Locale is unavailable');
  }
  return value;
}

export function LanguageSwitch() {
  const { locale, setLocale, t } = useLocale();
  return (
    <label className="flex flex-col gap-1 px-3 text-sm">
      {t('admin.language')}
      <select
        className="h-9 rounded-md border border-input bg-background px-3"
        value={locale}
        onChange={(event) => setLocale(event.target.value === 'ur' ? 'ur' : 'en')}
      >
        <option value="en">{t('admin.language.en')}</option>
        <option value="ur">{t('admin.language.ur')}</option>
      </select>
    </label>
  );
}
