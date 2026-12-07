import { t } from '@zk/i18n';
import { Body, Button, Title } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { request } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';

type Stop = { id: string; position: number; name: string; address: string; qty: number; product: string; status: string; lat: string; lng: string };
type Route = { id: string; slot: string; loaded: boolean; stops: Stop[] };

export default function RouteScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [routes, setRoutes] = useState<Route[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void readSession(deviceStore())
      .then(async (session) => {
        if (!session) {
          router.replace('/');
          return;
        }
        const payload = await request('/run/route', 'GET', session.accessToken);
        if (Array.isArray(payload)) {
          setRoutes(payload.filter(isRoute));
        }
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')));
  }, [locale, router]);

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.route')}</Title>
      {routes.length === 0 ? <Body>{t(locale, 'rider.noRoute')}</Body> : null}
      {routes.map((route) =>
        route.stops.map((stop) => (
          <View key={stop.id}>
            <Button
              label={`${stop.position}. ${stop.name} · ${stop.product} · ${stop.qty} · ${stop.status}`}
              onPress={() => router.push(`/stop/${stop.id}` as Href)}
            />
            <Button
              label={stop.address}
              onPress={() => {
                void Linking.openURL(`https://maps.google.com/?q=${stop.lat},${stop.lng}`);
              }}
            />
          </View>
        )),
      )}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.back')} onPress={() => router.back()} />
    </Page>
  );
}

function isRoute(value: unknown): value is Route {
  return typeof value === 'object' && value !== null && 'stops' in value && Array.isArray((value as { stops: unknown }).stops);
}
