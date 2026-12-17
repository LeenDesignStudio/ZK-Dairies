'use client';

import { t, type Locale, type MessageKey } from '@zk/i18n';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocale } from '@/lib/locale';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  roles: string[];
  permissions: string[];
};

export type Session = {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
};

type SessionApi = {
  session: Session | null;
  setSession: (session: Session | null) => void;
  call: (path: string, init?: RequestInit) => Promise<Response>;
};

const SessionContext = createContext<SessionApi | null>(null);

const loginErrors: Record<string, MessageKey> = {
  'Account locked': 'admin.login.locked',
  'Invalid email or password': 'admin.login.invalid',
  'Invalid sign-in code': 'admin.login.totpInvalid',
  'Sign-in code required': 'admin.login.totpRequired',
  'Not allowed': 'admin.error',
};

export function messageFrom(locale: Locale, body: unknown): string {
  const raw = typeof body === 'object' && body !== null && 'message' in body ? body.message : undefined;
  const text = typeof raw === 'string' ? raw : Array.isArray(raw) ? raw.join('\n') : '';
  const key = loginErrors[text];
  return key ? t(locale, key) : text || t(locale, 'admin.error');
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  sessionRef.current = session;

  const refresh = useCallback(async (): Promise<string | null> => {
    const response = await fetch('/backend/auth/refresh', { method: 'POST', credentials: 'include' });
    if (!response.ok) {
      setSession(null);
      return null;
    }
    const next = (await response.json()) as Session;
    setSession(next);
    return next.accessToken;
  }, []);

  const call = useCallback(
    async (path: string, init?: RequestInit): Promise<Response> => {
      const send = (token: string) =>
        fetch(`/backend${path}`, {
          ...init,
          credentials: 'include',
          headers: {
            ...(init?.body ? { 'content-type': 'application/json' } : {}),
            authorization: `Bearer ${token}`,
            ...(init?.headers ?? {}),
          },
        });
      const current = sessionRef.current?.accessToken;
      if (!current) {
        return new Response(null, { status: 401 });
      }
      const first = await send(current);
      if (first.status !== 401) {
        return first;
      }
      const next = await refresh();
      if (!next) {
        return first;
      }
      return send(next);
    },
    [refresh],
  );

  useEffect(() => {
    void refresh().finally(() => setReady(true));
  }, [refresh]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    // The reset link from the email opens /login/reset while signed out.
    if (!session && pathname !== '/login' && !pathname.startsWith('/login/')) {
      router.replace('/login');
    }
    if (session && pathname === '/login') {
      router.replace('/');
    }
  }, [ready, session, pathname, router]);

  if (!ready) {
    return <p className="p-8 text-sm text-muted-foreground">{t('admin.loading')}</p>;
  }

  return (
    <SessionContext.Provider value={{ session, setSession, call }}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionApi {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('Session is unavailable');
  }
  return value;
}
