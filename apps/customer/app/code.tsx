import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { requestCode, verifyCode } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { saveSession } from '../src/session';
import { deviceStore } from '../src/store';

export default function CodeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ phone?: string }>();
  const phone = typeof params.phone === 'string' ? params.phone : '';
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const verify = () => {
    setBusy(true);
    setError('');
    void verifyCode(phone, code)
      .then(async (session) => {
        await saveSession(deviceStore(), session);
        router.replace('/home');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const resend = () => {
    setError('');
    void requestCode(phone).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
    });
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.signIn')}</Title>
      <Body>{t(locale, 'app.codeLead')}</Body>
      <Field label={t(locale, 'app.code')} value={code} onChangeText={setCode} keyboard="number-pad" />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.verify')} onPress={verify} disabled={busy || code.trim().length !== 6} />
      <Button label={t(locale, 'app.resend')} onPress={resend} disabled={phone.length === 0} />
    </Page>
  );
}
