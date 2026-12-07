import { formatPaisa } from '@zk/shared';
import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError, request, syncOutbox } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { clearSession, readSession } from '../src/session';
import { deviceStore } from '../src/store';
import { stopTracking } from '../src/track';

type Home = {
  name: string;
  shiftOpen: boolean;
  delivered: number;
  failed: number;
  onTime: number;
  rating: number | null;
  collected: number;
  handed: number;
};

export default function HomeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [home, setHome] = useState<Home | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [queued, setQueued] = useState(false);

  const load = async () => {
    const store = deviceStore();
    await syncOutbox(store);
    const session = await readSession(store);
    if (!session) {
      router.replace('/');
      return;
    }
    const payload = await request('/run', 'GET', session.accessToken);
    if (isHome(payload)) {
      setHome(payload);
    }
  };

  useEffect(() => {
    void load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')));
  }, [locale, router]);

  const post = (path: string, body: unknown) => {
    setError('');
    setQueued(false);
    void readSession(deviceStore())
      .then((session) => request(path, 'POST', session?.accessToken, body))
      .then(() => load())
      .catch((caught: unknown) => {
        if (caught instanceof ApiError) {
          setError(caught.message);
          return;
        }
        setQueued(true);
      });
  };

  const paisa = rupees(amount);

  return (
    <Page locale={locale}>
      <Title>{home ? home.name : t(locale, 'admin.loading')}</Title>
      <Body>{`${t(locale, 'rider.performance')} · ${t(locale, 'rider.deliver')} ${home?.delivered ?? 0} · ${t(locale, 'rider.fail')} ${home?.failed ?? 0}`}</Body>
      <Body>{`${t(locale, 'rider.onTime')} ${home?.onTime ?? 0} · ${home?.rating ?? 0}`}</Body>
      <Body>{`${t(locale, 'rider.collected')} ${formatPaisa(home?.collected ?? 0, locale)} · ${t(locale, 'rider.handed')} ${formatPaisa(home?.handed ?? 0, locale)}`}</Body>
      {queued ? <Body>{t(locale, 'rider.offline')}</Body> : null}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.shiftStart')} onPress={() => router.push('/location')} />
      <Button
        label={t(locale, 'rider.shiftEnd')}
        onPress={() => {
          void stopTracking().then(() => post('/run/shift', { action: 'end' }));
        }}
      />
      <Button label={t(locale, 'rider.route')} onPress={() => router.push('/route' as Href)} />
      <Button label={t(locale, 'rider.load')} onPress={() => router.push('/load' as Href)} />
      <Button label={t(locale, 'rider.cash')} onPress={() => router.push('/cash' as Href)} />
      <Field label={t(locale, 'rider.amount')} value={amount} onChangeText={setAmount} keyboard="decimal-pad" />
      <Button label={t(locale, 'rider.handover')} onPress={() => paisa !== null && post('/run/handover', { amount: paisa })} disabled={paisa === null} />
      <Field label={t(locale, 'rider.note')} value={note} onChangeText={setNote} />
      <Button label={t(locale, 'rider.report')} onPress={() => note.trim().length > 0 && post('/run/report', { kind: 'ISSUE', body: note })} />
      <Button label={t(locale, 'rider.emergency')} onPress={() => note.trim().length > 0 && post('/run/report', { kind: 'EMERGENCY', body: note })} tone="danger" />
      <Button
        label={t(locale, 'rider.signOut')}
        onPress={() => {
          void clearSession(deviceStore()).then(() => router.replace('/'));
        }}
      />
    </Page>
  );
}

function isHome(value: unknown): value is Home {
  return typeof value === 'object' && value !== null && 'name' in value && 'shiftOpen' in value;
}

function rupees(text: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) {
    return null;
  }
  const parts = text.trim().split('.');
  const paisa = Number(parts[0] ?? '0') * 100 + Number((parts[1] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(paisa) || paisa < 0 || paisa > 100_000_000) {
    return null;
  }
  return paisa;
}
