import { t, type Locale } from '@zk/i18n';
import { Button } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { readSession } from './session';
import { deviceStore } from './store';

export function useToken(): string | null {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void readSession(deviceStore()).then((session) => {
      if (!active) {
        return;
      }
      if (!session) {
        router.replace('/');
        return;
      }
      setToken(session.accessToken);
    });
    return () => {
      active = false;
    };
  }, [router]);
  return token;
}

export function Back({ locale }: { locale: Locale }) {
  const router = useRouter();
  return <Button label={t(locale, 'app.back')} onPress={() => router.back()} />;
}

export function Go({ label, href }: { label: string; href: string }) {
  const router = useRouter();
  return <Button label={label} onPress={() => router.push(href as Href)} />;
}

export function fault(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : 'That did not work';
}
