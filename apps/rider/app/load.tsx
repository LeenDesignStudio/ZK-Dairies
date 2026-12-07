import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApiError, request } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';

type Product = { productId: string; name: string };
type Route = { id: string; slot: string; loaded: boolean; products: Product[] };

export default function LoadScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [routes, setRoutes] = useState<Route[]>([]);
  const [counts, setCounts] = useState<Record<string, string>>({});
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
          setRoutes(payload.map(asRoute).filter((row): row is Route => row !== null));
        }
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')));
  }, [locale, router]);

  const save = (route: Route) => {
    const lines = route.products.map((product) => ({
      productId: product.productId,
      qty: Number(counts[`${route.id}:${product.productId}`] ?? ''),
    }));
    if (lines.some((line) => !Number.isInteger(line.qty) || line.qty < 0)) {
      setError(t(locale, 'rider.load'));
      return;
    }
    setError('');
    void readSession(deviceStore())
      .then((session) => request('/run/load', 'POST', session?.accessToken, { routeId: route.id, lines }))
      .then(() => router.back())
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : t(locale, 'rider.offline')));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.load')}</Title>
      {routes.length === 0 ? <Body>{t(locale, 'rider.noRoute')}</Body> : null}
      {routes.map((route) => (
        <View key={route.id}>
          <Body>{route.slot}</Body>
          {route.products.map((product) => (
            <Field
              key={product.productId}
              label={product.name}
              value={counts[`${route.id}:${product.productId}`] ?? ''}
              onChangeText={(text) => setCounts((current) => ({ ...current, [`${route.id}:${product.productId}`]: text }))}
              keyboard="number-pad"
            />
          ))}
          <Button label={t(locale, 'rider.save')} onPress={() => save(route)} disabled={route.products.length === 0} />
        </View>
      ))}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.back')} onPress={() => router.back()} />
    </Page>
  );
}

function asRoute(value: unknown): Route | null {
  if (typeof value !== 'object' || value === null || !('id' in value) || !('stops' in value)) {
    return null;
  }
  const row = value as { id: unknown; slot: unknown; loaded: unknown; stops: unknown };
  if (typeof row.id !== 'string' || !Array.isArray(row.stops)) {
    return null;
  }
  const products = new Map<string, string>();
  for (const stop of row.stops) {
    if (typeof stop !== 'object' || stop === null) {
      continue;
    }
    const item = stop as { productId?: unknown; product?: unknown };
    if (typeof item.productId === 'string' && typeof item.product === 'string') {
      products.set(item.productId, item.product);
    }
  }
  return {
    id: row.id,
    slot: typeof row.slot === 'string' ? row.slot : '',
    loaded: row.loaded === true,
    products: [...products.entries()].map(([productId, name]) => ({ productId, name })),
  };
}
