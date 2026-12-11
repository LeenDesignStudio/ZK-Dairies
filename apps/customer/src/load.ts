import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';
import { authed } from './client';
import { fault } from './gate';

/** Loads signed-in data, sends the customer to the welcome screen if the session is gone. */
export function useAuthed<T>(load: (token: string) => Promise<T>): {
  data: T | null;
  error: string;
  reload: () => void;
} {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    void authed(load)
      .then((value) => {
        if (active) {
          setData(value);
          setError('');
        }
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }
        if (caught instanceof ApiError && caught.status === 401) {
          router.replace('/');
          return;
        }
        setError(fault(caught));
      });
    return () => {
      active = false;
    };
    // `load` is a stable module function at every call site; reload with `tick`.
  }, [router, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, error, reload };
}
