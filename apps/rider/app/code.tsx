import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { request } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { deviceId, saveSession } from '../src/session';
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
    void deviceId(deviceStore())
      .then((id) => request('/auth/rider/otp/verify', 'POST', undefined, { phone, code, deviceId: id }))
      .then(async (payload) => {
        if (!isResult(payload)) {
          setError(t(locale, 'admin.error'));
          return;
        }
        if (payload.status === 'PENDING') {
          router.replace('/pending');
          return;
        }
        await saveSession(deviceStore(), { accessToken: payload.accessToken, refreshToken: payload.refreshToken });
        router.replace('/home');
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')))
      .finally(() => setBusy(false));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.verify')}</Title>
      <Body>{t(locale, 'app.codeLead')}</Body>
      <Field label={t(locale, 'rider.code')} value={code} onChangeText={setCode} keyboard="number-pad" />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.verify')} onPress={verify} disabled={busy || code.trim().length !== 6} />
    </Page>
  );
}

function isResult(value: unknown): value is { status: 'PENDING' } | { status: 'ACTIVE'; accessToken: string; refreshToken: string } {
  if (typeof value !== 'object' || value === null || !('status' in value)) {
    return false;
  }
  const row = value as Record<string, unknown>;
  if (row.status === 'PENDING') {
    return true;
  }
  return row.status === 'ACTIVE' && typeof row.accessToken === 'string' && typeof row.refreshToken === 'string';
}
