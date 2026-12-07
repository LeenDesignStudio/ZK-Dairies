import { t } from '@zk/i18n';
import { Body, Button, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, request } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';
import { startTracking } from '../src/track';

export default function LocationScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const allow = () => {
    setBusy(true);
    setError('');
    void startTracking(t(locale, 'rider.locationTitle'), t(locale, 'rider.locationLead'))
      .then(async (tracked) => {
        if (Platform.OS !== 'web' && !tracked) {
          return;
        }
        const session = await readSession(deviceStore());
        if (!session) {
          router.replace('/');
          return;
        }
        const point = tracked ? await phonePoint() : await browserPoint();
        if (!point) {
          return;
        }
        await request('/run/shift', 'POST', session.accessToken, { action: 'start', lat: point.lat, lng: point.lng });
        router.replace('/home');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : t(locale, 'rider.offline'));
      })
      .finally(() => setBusy(false));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.locationTitle')}</Title>
      <Body>{t(locale, 'rider.locationLead')}</Body>
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.locationAllow')} onPress={allow} disabled={busy} />
      <Button label={t(locale, 'rider.back')} onPress={() => router.back()} />
    </Page>
  );
}

async function phonePoint(): Promise<{ lat: number; lng: number } | null> {
  const Location = await import('expo-location');
  const position = await Location.getCurrentPositionAsync({});
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

function browserPoint(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  });
}
