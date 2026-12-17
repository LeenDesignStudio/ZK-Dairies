'use client';

import type { MessageKey } from '@zk/i18n';
import { businessDateIso, formatRupees, type Permission } from '@zk/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Values = Readonly<Record<string, string | number>>;

export type Words = {
  lang: 'en' | 'ur';
  w: (key: MessageKey, values?: Values) => string;
  money: (paisa: number) => string;
  /** "+ 3,000" or "− 770", as the ledger tables show it. */
  signed: (paisa: number) => string;
  number: (value: number) => string;
  day: (iso: string, weekday?: boolean) => string;
  clock: (iso: string) => string;
  /** "Today 7:38 am", "Yesterday 6:02 pm", or "2 Dec 7:30 pm". */
  when: (iso: string) => string;
  /** The same without the time. */
  dayWord: (iso: string) => string;
};

function dated(iso: string): { date: Date; timeZone: string } {
  return iso.length === 10 ? { date: new Date(`${iso}T00:00:00Z`), timeZone: 'UTC' } : { date: new Date(iso), timeZone: 'Asia/Karachi' };
}

/** Text, money, and dates in the language the person chose. */
export function useWords(): Words {
  const { locale, t } = useLocale();
  return useMemo(() => {
    const lang = locale === 'ur' ? 'ur' : 'en';
    const tag = lang === 'ur' ? 'ur-PK-u-nu-latn' : 'en-GB';
    const number = (value: number) => new Intl.NumberFormat('en-PK').format(value);
    const w = (key: MessageKey, values: Values = {}) => t(key).replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
    const day = (iso: string, weekday = false) => {
      const { date, timeZone } = dated(iso);
      return new Intl.DateTimeFormat(tag, { weekday: weekday ? 'short' : undefined, day: 'numeric', month: 'short', timeZone }).format(date).replace(',', '');
    };
    const clock = (iso: string) => new Intl.DateTimeFormat(lang === 'ur' ? tag : 'en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' }).format(new Date(iso));
    const dayWord = (iso: string) => {
      const on = iso.length === 10 ? iso : businessDateIso(new Date(iso));
      const now = Date.now();
      return on === businessDateIso(new Date(now)) ? w('ops.today') : on === businessDateIso(new Date(now - 86_400_000)) ? w('ops.yesterday') : day(iso);
    };
    return {
      lang,
      w,
      number,
      money: (paisa) => formatRupees(paisa),
      signed: (paisa) => `${paisa < 0 ? '−' : '+'} ${formatRupees(Math.abs(paisa)).replace(/^PKR\s/, '')}`,
      day,
      clock,
      dayWord,
      when: (iso) => `${dayWord(iso)} ${clock(iso)}`,
    };
  }, [locale, t]);
}

export function useCan(permission: Permission): boolean {
  return useSession().session?.user.permissions.includes(permission) ?? false;
}

/** Reads one address and keeps it until it is asked for again. A null path reads nothing. */
export function useLoad<T>(path: string | null): { data: T | null; error: string; loading: boolean; reload: () => Promise<void> } {
  const { call } = useSession();
  const { locale } = useLocale();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(path !== null);
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const turn = (latest.current += 1);
    if (path === null) {
      setData(null);
      setLoading(false);
      return;
    }
    const response = await call(path).catch(() => null);
    const body: unknown = await response?.json().catch(() => null);
    // A slower answer for an older address must not replace the newer one.
    if (turn !== latest.current) {
      return;
    }
    setLoading(false);
    if (!response?.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setData(body as T);
  }, [call, locale, path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, loading, reload };
}

/** Sends a change. Answers the saved row, or null after putting the reason in `error`. */
export function useAct(): { busy: boolean; error: string; setError: (text: string) => void; act: <T = unknown>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<T | null> } {
  const { call } = useSession();
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = useCallback(
    async <T,>(method: string, path: string, body?: unknown): Promise<T | null> => {
      setBusy(true);
      setError('');
      const response = await call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).catch(() => null);
      const answer: unknown = await response?.json().catch(() => ({}));
      setBusy(false);
      if (!response?.ok) {
        setError(messageFrom(locale, answer));
        return null;
      }
      return (answer ?? {}) as T;
    },
    [call, locale],
  );
  return { busy, error, setError, act };
}

/** Saves text or bytes as a file on the person's computer. */
export function saveFile(name: string, content: BlobPart, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Cells that a spreadsheet would run as a formula are kept as text. */
export function csvOf(rows: readonly (readonly (string | number)[])[]): string {
  const cell = (value: string | number) => {
    const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
}

export function initialsOf(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
}

export function isoDaysAgo(days: number): string {
  return businessDateIso(new Date(Date.now() - days * 86_400_000));
}

/** Last four digits only; the rest of a customer's phone stays hidden on shared screens. */
export function maskPhone(phone: string): string {
  return phone.length > 4 ? `${phone.slice(0, 3)} ••• ${phone.slice(-4)}` : phone;
}
