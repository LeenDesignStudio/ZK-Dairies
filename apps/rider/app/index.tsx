import { t } from '@zk/i18n';
import { Btn, color, Icon, Input, LinkText, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import mark from '../assets/mark.png';
import { request } from '../src/api';
import { useLocale } from '../src/locale';
import { fill } from '../src/rider';
import { deviceId, readSession, saveSession } from '../src/session';
import { deviceStore } from '../src/store';

type Step = 'phone' | 'code' | 'pending';

function isResult(
  value: unknown,
): value is
  { status: 'PENDING' } | { status: 'ACTIVE'; accessToken: string; refreshToken: string } {
  if (typeof value !== 'object' || value === null || !('status' in value)) {
    return false;
  }
  const row = value as Record<string, unknown>;
  if (row.status === 'PENDING') {
    return true;
  }
  return (
    row.status === 'ACTIVE' &&
    typeof row.accessToken === 'string' &&
    typeof row.refreshToken === 'string'
  );
}

/** Keeps the 10 local digits after +92 / 0. */
function localDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  const local = digits.startsWith('92')
    ? digits.slice(2)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits;
  return local.slice(0, 10);
}

// Rider 01 · Sign in
export default function SignInScreen() {
  const router = useRouter();
  const { locale, toggle } = useLocale();
  const [step, setStep] = useState<Step>('phone');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const phone = `+92${digits}`;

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
    void request('/auth/rider/otp', 'POST', undefined, { phone })
      .then(() => {
        setCode('');
        setStep('code');
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')),
      )
      .finally(() => setBusy(false));
  };

  const verify = () => {
    setBusy(true);
    setError('');
    void deviceId(deviceStore())
      .then((id) =>
        request('/auth/rider/otp/verify', 'POST', undefined, { phone, code, deviceId: id }),
      )
      .then(async (payload) => {
        if (!isResult(payload)) {
          setError(t(locale, 'admin.error'));
          return;
        }
        if (payload.status === 'PENDING') {
          setStep('pending');
          return;
        }
        await saveSession(deviceStore(), {
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
        });
        router.replace('/home');
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')),
      )
      .finally(() => setBusy(false));
  };

  return (
    <Shell locale={locale} tone="white" padX={24} gap={16}>
      <View style={{ height: 32 }} />
      <Row gap={12}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: color.line,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Image
            source={mark}
            accessibilityIgnoresInvertColors
            style={{ width: 38, height: 38 }}
            resizeMode="contain"
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T f="heading" size={20}>
            {t(locale, 'rd.brand')}
          </T>
          <T size={13} tint="muted">
            {t(locale, 'rd.brandLead')}
          </T>
        </View>
        <Pressable accessibilityRole="button" onPress={toggle} hitSlop={8}>
          <T f="semibold" size={14} tint="brand">
            {locale === 'en' ? 'اردو' : 'English'}
          </T>
        </Pressable>
      </Row>
      <T f="heading" size={24}>
        {t(locale, 'rd.signIn')}
      </T>
      <Input
        label={t(locale, 'rd.mobile')}
        prefix="+92"
        value={digits}
        onChangeText={(text) => setDigits(localDigits(text))}
        keyboard="phone-pad"
        placeholder="301 5550192"
        maxLength={12}
      />
      {step !== 'phone' ? (
        <>
          <Input
            label={t(locale, 'rd.code')}
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
            keyboard="number-pad"
            hint={fill(locale, 'rd.codeSent', { phone })}
            maxLength={6}
            autoFocus
          />
          <LinkText label={t(locale, 'rd.changeNumber')} onPress={() => setStep('phone')} />
        </>
      ) : null}
      {step === 'pending' ? (
        <View style={{ backgroundColor: color.warningSoft, borderRadius: 14, padding: 14, gap: 8 }}>
          <Row gap={8}>
            <Icon name="lock" size={18} tint="warning" />
            <T f="bold" size={14} style={{ color: '#78350F' }}>
              {t(locale, 'rd.newPhone')}
            </T>
          </Row>
          <T size={13} lh={1.4} style={{ color: '#78350F' }}>
            {t(locale, 'rd.newPhoneBody')}
          </T>
          <Row gap={8}>
            <View
              style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.warning }}
            />
            <T f="semibold" size={13} style={{ color: '#78350F' }}>
              {t(locale, 'rd.waiting')}
            </T>
          </Row>
        </View>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Spacer />
      {step === 'phone' ? (
        <Btn
          label={t(locale, 'rider.sendCode')}
          disabled={busy || digits.length !== 10}
          onPress={send}
        />
      ) : null}
      {step === 'code' ? (
        <Btn
          label={t(locale, 'rider.verify')}
          disabled={busy || code.length !== 6}
          onPress={verify}
        />
      ) : null}
      {step === 'pending' ? (
        <Btn label={t(locale, 'rd.checkAgain')} kind="secondary" disabled={busy} onPress={send} />
      ) : null}
    </Shell>
  );
}
