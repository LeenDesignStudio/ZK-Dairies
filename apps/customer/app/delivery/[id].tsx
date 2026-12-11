import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { LIVE_REFRESH_MS, tileOf } from '@zk/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { apiBase } from '../../src/api';
import { authed, loadStop, rateStop, type StopDetail } from '../../src/client';
import { Page } from '../../src/frame';
import { Back, fault, useToken } from '../../src/gate';
import { statusLabel } from '../../src/labels';
import { useLocale } from '../../src/locale';

export default function DeliveryScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [stop, setStop] = useState<StopDetail | null>(null);
  const [stars, setStars] = useState('5');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || id.length === 0) {
      return;
    }
    let active = true;
    const load = () => {
      void authed((access) => loadStop(access, id))
        .then((next) => {
          if (active) {
            setStop(next);
          }
        })
        .catch((caught: unknown) => {
          if (active) {
            setError(fault(caught));
          }
        });
    };
    load();
    const timer = setInterval(load, LIVE_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token, id]);

  const rate = () => {
    const score = Number(stars);
    if (!token || !Number.isInteger(score) || score < 1 || score > 5) {
      setError(t(locale, 'app.error'));
      return;
    }
    setError('');
    void authed((access) => rateStop(access, id, score, comment))
      .then(() => authed((access) => loadStop(access, id)))
      .then(setStop)
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Page locale={locale}>
      <Title>{stop ? stop.product : t(locale, 'app.loading')}</Title>
      {stop ? (
        <Body>{`${stop.date} · ${stop.qty} · ${stop.slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning')} · ${statusLabel(locale, stop.status)}`}</Body>
      ) : null}
      <Body>{t(locale, 'app.rider')}</Body>
      {stop?.rider ? (
        <>
          <Body>{`${stop.rider.name} · ${stop.rider.seenAt}`}</Body>
          {stop.rider.etaSeconds !== null && stop.rider.etaSeconds > 0 ? (
            <Body>{`${t(locale, 'app.eta')} ${Math.max(1, Math.round(stop.rider.etaSeconds / 60))} ${t(locale, 'app.minutes')}`}</Body>
          ) : null}
          <RiderTiles token={token} lat={stop.rider.lat} lng={stop.rider.lng} />
        </>
      ) : (
        <Body>{t(locale, 'app.noRider')}</Body>
      )}
      {stop?.proof ? <Body>{stop.proof.type}</Body> : null}
      {stop?.proof?.url ? <Button label={t(locale, 'app.proof')} onPress={() => void Linking.openURL(stop.proof?.url ?? '')} /> : null}
      {stop?.rating ? <Body>{`${t(locale, 'app.rate')} ${stop.rating.stars}`}</Body> : null}
      {stop?.rating?.comment ? <Body>{stop.rating.comment}</Body> : null}
      <Field label={t(locale, 'app.rate')} value={stars} onChangeText={setStars} keyboard="number-pad" />
      <Field label={t(locale, 'app.comment')} value={comment} onChangeText={setComment} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.rate')} onPress={rate} />
      <Back locale={locale} />
    </Page>
  );
}

function RiderTiles({ token, lat, lng }: { token: string | null; lat: string; lng: string }) {
  const [urls, setUrls] = useState<string[]>([]);
  const pointLat = Number(lat);
  const pointLng = Number(lng);
  useEffect(() => {
    if (!token || !Number.isFinite(pointLat) || !Number.isFinite(pointLng)) {
      return;
    }
    let active = true;
    const tile = tileOf(pointLat, pointLng, 15);
    const x = Math.floor(tile.x);
    const y = Math.floor(tile.y);
    void (async () => {
      const next: string[] = [];
      for (const row of [y, y + 1]) {
        for (const col of [x, x + 1]) {
          const response = await fetch(`${apiBase()}/me/map-tiles/15/${col}/${row}`, { headers: { Authorization: `Bearer ${token}` } });
          if (!response.ok) {
            continue;
          }
          const bytes = new Uint8Array(await response.arrayBuffer());
          let binary = '';
          for (const byte of bytes) {
            binary += String.fromCharCode(byte);
          }
          next.push(`data:image/png;base64,${btoa(binary)}`);
        }
      }
      if (active) {
        setUrls(next);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, pointLat, pointLng]);
  if (urls.length === 0) {
    return null;
  }
  return (
    <View style={{ width: 256, height: 256, marginBottom: 16 }}>
      {urls.map((url, index) => (
        <Image key={url.slice(0, 40)} source={{ uri: url }} style={{ position: 'absolute', width: 128, height: 128, left: (index % 2) * 128, top: Math.floor(index / 2) * 128 }} />
      ))}
    </View>
  );
}
