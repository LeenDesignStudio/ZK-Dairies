import { t, type Locale, type MessageKey } from '@zk/i18n';
import { TabBar } from '@zk/mobile-ui';
import { formatPaisa } from '@zk/shared';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, pendingCount, request, syncOutbox } from './api';
import { readSession } from './session';
import { deviceStore } from './store';

export type Home = {
  name: string;
  phone: string;
  shiftOpen: boolean;
  delivered: number;
  failed: number;
  onTime: number;
  rating: number | null;
  collected: number;
  handed: number;
};

export type Stop = {
  id: string;
  position: number;
  customerId: string;
  name: string;
  productId: string;
  address: string;
  instructions: string;
  product: string;
  unit: string;
  qty: number;
  status: string;
  lat: string;
  lng: string;
};

export type Route = { id: string; slot: string; loaded: boolean; stops: Stop[] };

export type StopDetail = {
  id: string;
  customerId: string;
  name: string;
  address: string;
  instructions: string;
  product: string;
  unit: string;
  qty: number;
  status: string;
  slot: string;
  lat: string;
  lng: string;
  proof: string | null;
};

export const OPEN = ['SCHEDULED', 'OUT'];

export function fill(
  locale: Locale,
  key: MessageKey,
  values: Record<string, string | number>,
): string {
  let text = t(locale, key);
  for (const [name, value] of Object.entries(values)) {
    text = text.split(`{${name}}`).join(String(value));
  }
  return text;
}

/** PKR 1,234 without the trailing .00 */
export function rupees(paisa: number, locale: Locale): string {
  return formatPaisa(paisa, locale).replace(/\.00$/, '');
}

/** "1,250.5" → 125050 paisa; null when it is not a sensible amount. */
export function toPaisa(text: string): number | null {
  const clean = text.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    return null;
  }
  const [whole, part = ''] = clean.split('.');
  const paisa = Number(whole ?? '0') * 100 + Number(part.padEnd(2, '0'));
  return Number.isSafeInteger(paisa) && paisa <= 100_000_000 ? paisa : null;
}

export function slotText(locale: Locale, slot: string): string {
  return slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning');
}

export function qtyText(qty: number, unit: string, product?: string): string {
  return `${qty} × ${[unit, product].filter((part) => part && part.length > 0).join(' ')}`;
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function today(locale: Locale, withTime = false): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withTime ? { hour: 'numeric', minute: '2-digit', hour12: true } : {}),
    timeZone: 'Asia/Karachi',
  })
    .format(new Date())
    .replace(',', ' ·');
}

export function errorText(locale: Locale, caught: unknown): string {
  if (caught instanceof ApiError) {
    return caught.message;
  }
  return t(locale, 'rd.queued');
}

/** Sends a rider action. Resolves 'queued' when the phone is offline and the action was saved for later. */
export async function act(path: string, body: unknown = {}): Promise<'sent' | 'queued'> {
  const session = await readSession(deviceStore());
  try {
    await request(path, 'POST', session?.accessToken, body);
    return 'sent';
  } catch (caught) {
    if (caught instanceof ApiError) {
      throw caught;
    }
    return 'queued';
  }
}

function isHome(value: unknown): value is Home {
  return typeof value === 'object' && value !== null && 'name' in value && 'shiftOpen' in value;
}

function isRoute(value: unknown): value is Route {
  return (
    typeof value === 'object' &&
    value !== null &&
    'stops' in value &&
    Array.isArray((value as { stops: unknown }).stops)
  );
}

export type Run = { home: Home; routes: Route[]; pending: number };

/** Loads the rider's day. Sends any saved offline actions first; redirects to sign-in without a session. */
export function useRun(): { data: Run | null; error: string; reload: () => void } {
  const router = useRouter();
  const [data, setData] = useState<Run | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      const store = deviceStore();
      await syncOutbox(store).catch(() => undefined);
      const session = await readSession(store);
      if (!session) {
        router.replace('/');
        return;
      }
      const [home, routes, pending] = await Promise.all([
        request('/run', 'GET', session.accessToken),
        request('/run/route', 'GET', session.accessToken),
        pendingCount(),
      ]);
      if (live && isHome(home)) {
        setData({ home, routes: Array.isArray(routes) ? routes.filter(isRoute) : [], pending });
        setError('');
      }
    })().catch(async (caught: unknown) => {
      if (!live) {
        return;
      }
      if (caught instanceof ApiError && caught.status === 401) {
        router.replace('/');
        return;
      }
      setError(caught instanceof Error ? caught.message : 'That did not work');
    });
    return () => {
      live = false;
    };
  }, [router, tick]);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, error, reload };
}

export type RiderTab = 'route' | 'load' | 'cash' | 'shift';

export function RiderTabs({ locale, active }: { locale: Locale; active: RiderTab }) {
  const router = useRouter();
  const paths: Record<RiderTab, '/route' | '/load' | '/cash' | '/home'> = {
    route: '/route',
    load: '/load',
    cash: '/cash',
    shift: '/home',
  };
  return (
    <TabBar
      active={active}
      onPress={(key) => router.replace(paths[key as RiderTab])}
      tabs={[
        { key: 'route', label: t(locale, 'rd.tab.route'), icon: 'route' },
        { key: 'load', label: t(locale, 'rd.tab.load'), icon: 'box' },
        { key: 'cash', label: t(locale, 'rd.tab.cash'), icon: 'cash' },
        { key: 'shift', label: t(locale, 'rd.tab.shift'), icon: 'clock' },
      ]}
    />
  );
}
