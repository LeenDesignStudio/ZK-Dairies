import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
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
    return () => {
      active = false;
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
        <Button
          label={`${stop.rider.name} · ${stop.rider.seenAt}`}
          onPress={() => void Linking.openURL(`https://maps.google.com/?q=${stop.rider?.lat},${stop.rider?.lng}`)}
        />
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
