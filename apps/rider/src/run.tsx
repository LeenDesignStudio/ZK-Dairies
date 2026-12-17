import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, read, syncOutbox, write, type WriteResult } from './api';
import { withWaiting, type CashLine, type Day, type Home, type Route } from './day';
import { listItems, readCache, writeCache } from './outbox';
import type { Meta, OutboxItem } from './queue';
import { clearSession, readSession } from './session';
import { deviceStore } from './store';

const CACHE = 'zk.rider.day';
const RETRY_MS = 30_000;

type RunState = {
  day: Day | null;
  items: OutboxItem[];
  waiting: number;
  offline: boolean;
  syncedAt: string | null;
  error: string;
  refresh: () => Promise<void>;
  act: (path: string, body: Record<string, unknown>, meta: Meta) => Promise<WriteResult>;
  signOut: () => Promise<void>;
};

const RunContext = createContext<RunState | null>(null);

type Saved = { date: string; at: string; day: Day };

/** One copy of the day for every screen. It survives a lost connection and shows saved actions as done. */
export function RunProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');

  const signOut = useCallback(async () => {
    const store = deviceStore();
    await clearSession(store);
    await writeCache(CACHE, '');
    setSaved(null);
    router.replace('/');
  }, [router]);

  const refresh = useCallback(async () => {
    if (!(await readSession(deviceStore()))) {
      router.replace('/');
      return;
    }
    await syncOutbox();
    setItems(await listItems());
    try {
      const [home, routes, cash] = await Promise.all([read('/run'), read('/run/route'), read('/run/cash')]);
      const next: Saved = { date: today(), at: new Date().toISOString(), day: { home: home as Home, routes: routes as Route[], cash: cash as CashLine[] } };
      setSaved(next);
      setOffline(false);
      setError('');
      await writeCache(CACHE, JSON.stringify(next));
    } catch (caught) {
      if (caught instanceof ApiError) {
        if (caught.status === 401) {
          await signOut();
          return;
        }
        setOffline(false);
        setError(caught.message);
        return;
      }
      setOffline(true);
    }
  }, [router, signOut]);

  const act = useCallback(
    async (path: string, body: Record<string, unknown>, meta: Meta) => {
      try {
        const result = await write(path, body, meta);
        setOffline(result.queued);
        if (!result.queued) {
          await refresh();
        }
        return result;
      } finally {
        setItems(await listItems());
      }
    },
    [refresh],
  );

  useEffect(() => {
    void readSaved().then((row) => {
      if (row) {
        setSaved((current) => current ?? row);
      }
    });
    void listItems().then(setItems);
  }, []);

  const waiting = items.filter((item) => item.state === 'WAITING' && item.meta.action !== 'LOCATION').length;
  const stuck = waiting > 0 || offline;

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && saved) {
        void refresh();
      }
    });
    const timer = stuck ? setInterval(() => void refresh(), RETRY_MS) : null;
    return () => {
      listener.remove();
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [refresh, saved, stuck]);

  const day = useMemo(() => (saved ? withWaiting(saved.day, items) : null), [saved, items]);
  const value: RunState = { day, items, waiting, offline, syncedAt: saved?.at ?? null, error, refresh, act, signOut };
  return <RunContext.Provider value={value}>{children}</RunContext.Provider>;
}

export function useRun(): RunState {
  const value = useContext(RunContext);
  if (!value) {
    throw new Error('Run is unavailable');
  }
  return value;
}

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

async function readSaved(): Promise<Saved | null> {
  const text = await readCache(CACHE);
  try {
    const row = JSON.parse(text ?? 'null') as Saved | null;
    return row && row.date === today() ? row : null;
  } catch {
    return null;
  }
}
