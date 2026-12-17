import { t, type MessageKey } from '@zk/i18n';
import { Banner, Btn, Card, IconTile, Row, Scaffold, Txt, brand, white } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Check, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { ApiError } from '../src/api';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { currentPlace, startTracking, stopTracking } from '../src/track';

const POINTS: readonly MessageKey[] = ['run.notice.customers', 'run.notice.dispatch', 'run.notice.stop'];

/** The notice comes before the system question, every time a shift starts. */
export default function LocationScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    const tracked = await startTracking(t(locale, 'run.tracking'), t(locale, 'run.locationCardLead'));
    const place = tracked || Platform.OS === 'web' ? await currentPlace().catch(() => null) : null;
    if (!place) {
      await stopTracking();
      setError(t(locale, 'run.notice.denied'));
      return;
    }
    await act('/run/shift', { action: 'start', lat: place.lat, lng: place.lng, at: new Date().toISOString() }, { action: 'SHIFT_START' });
    router.replace('/shift' as Href);
  };

  const proceed = () => {
    setBusy(true);
    setError('');
    void start()
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  return (
    <Scaffold
      locale={locale}
      surface={white}
      footer={
        <>
          <Btn label={t(locale, 'run.notice.continue')} onPress={proceed} disabled={busy} />
          <Btn kind="link" label={t(locale, 'run.notice.later')} onPress={() => router.replace('/shift' as Href)} />
        </>
      }
    >
      <View style={{ flex: 1 }} />
      <View style={{ alignItems: 'center' }}>
        <IconTile icon={MapPin} tone="brand" size={80} round />
      </View>
      <Txt v="h1" center>{t(locale, 'run.notice.title')}</Txt>
      <Txt v="lead" center>{t(locale, 'run.notice.lead')}</Txt>
      <Card style={{ gap: 10 }}>
        {POINTS.map((key) => (
          <Row key={key} gap={8}>
            <Check size={18} color={brand} strokeWidth={2.5} />
            <View style={{ flex: 1 }}>
              <Txt v="small">{t(locale, key)}</Txt>
            </View>
          </Row>
        ))}
      </Card>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
      <View style={{ flex: 1 }} />
    </Scaffold>
  );
}
