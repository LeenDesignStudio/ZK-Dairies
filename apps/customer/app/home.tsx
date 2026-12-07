import { formatPaisa } from '@zk/shared';
import { t } from '@zk/i18n';
import { Body, Button, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { ApiError } from '../src/api';
import { remember } from '../src/cache';
import { authed, loadHome, type Home } from '../src/client';
import { Page } from '../src/frame';
import { fault, Go } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { clearSession } from '../src/session';
import { deviceStore } from '../src/store';

export default function HomeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [home, setHome] = useState<Home | null>(null);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void remember(deviceStore(), 'home', () => authed(loadHome))
      .then((result) => {
        if (!active) {
          return;
        }
        setHome(result.value);
        setCached(result.cached);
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
  }, [router]);

  const signOut = () => {
    void clearSession(deviceStore()).then(() => {
      router.replace('/');
    });
  };

  return (
    <Page locale={locale}>
      <Title>{home ? home.name : t(locale, 'app.loading')}</Title>
      <Body>{home ? `${t(locale, 'app.balance')} ${formatPaisa(home.balance, locale)}` : t(locale, 'app.home')}</Body>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      <Body>{t(locale, 'app.today')}</Body>
      {home && home.today.length === 0 ? <Body>{t(locale, 'app.noDelivery')}</Body> : null}
      {home?.today.map((stop) => (
        <Text key={stop.id} style={{ fontSize: 20, color: '#0F1B2D', marginBottom: 12 }}>
          {`${stop.product} ${stop.unit} · ${stop.qty} · ${stop.slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning')} · ${statusLabel(locale, stop.status)}`}
        </Text>
      ))}
      {home?.today.map((stop) => (
        <Go key={`go-${stop.id}`} label={t(locale, 'app.nav.track')} href={`/delivery/${stop.id}`} />
      ))}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Go label={t(locale, 'app.nav.addresses')} href="/addresses" />
      <Go label={t(locale, 'app.nav.subscriptions')} href="/subscriptions" />
      <Go label={t(locale, 'app.nav.calendar')} href="/calendar" />
      <Go label={t(locale, 'app.nav.shop')} href="/shop" />
      <Go label={t(locale, 'app.nav.wallet')} href="/wallet" />
      <Go label={t(locale, 'app.nav.invoices')} href="/invoices" />
      <Go label={t(locale, 'app.nav.support')} href="/support" />
      <Go label={t(locale, 'app.nav.profile')} href="/profile" />
      <Button label={t(locale, 'app.signOut')} onPress={signOut} />
    </Page>
  );
}
