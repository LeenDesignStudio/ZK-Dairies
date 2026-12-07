import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { requestCode } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';

export default function PhoneScreen() {
  const router = useRouter();
  const { locale, toggle } = useLocale();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void readSession(deviceStore()).then((session) => {
      if (session) {
        router.replace('/home');
      }
    });
  }, [router]);

  const send = () => {
    setBusy(true);
    setError('');
    void requestCode(phone)
      .then(() => {
        router.push({ pathname: '/code', params: { phone } });
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Page locale={locale}>
      <Pressable accessibilityRole="button" onPress={toggle} style={{ marginBottom: 24 }}>
        <Text style={{ fontSize: 18, color: '#9333EA' }}>
          {locale === 'en' ? t(locale, 'app.language') : t(locale, 'app.languageEn')}
        </Text>
      </Pressable>
      <Title>{t(locale, 'app.brand')}</Title>
      <Body>{t(locale, 'app.phoneLead')}</Body>
      <Field label={t(locale, 'app.phone')} value={phone} onChangeText={setPhone} keyboard="phone-pad" />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.sendCode')} onPress={send} disabled={busy || phone.trim().length < 10} />
      <Button label={t(locale, 'app.onboard')} onPress={() => router.push('/onboard')} />
    </Page>
  );
}
