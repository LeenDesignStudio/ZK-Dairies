import { t } from '@zk/i18n';
import { AppBar, Btn, color, font, LinkText, Notice, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { requestCode, verifyCode } from '../src/api';
import { useLocale } from '../src/locale';
import { saveSession } from '../src/session';
import { deviceStore } from '../src/store';

const LENGTH = 6;
const RESEND_AFTER = 60;

function spaced(phone: string): string {
  const match = /^\+92(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `+92 ${match[1]} ${match[2]} ${match[3]}` : phone;
}

// App 03 · Verify code
export default function CodeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ phone?: string }>();
  const phone = typeof params.phone === 'string' ? params.phone : '';
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_AFTER);

  useEffect(() => {
    if (wait <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setWait((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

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
    setWait(RESEND_AFTER);
    void requestCode(phone).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
    });
  };

  const clock = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}`;

  return (
    <Shell
      locale={locale}
      tone="white"
      padX={24}
      gap={18}
      bar={<AppBar title={t(locale, 'cx.verify.title')} onBack={() => router.back()} backLabel={t(locale, 'app.back')} />}
    >
      <T f="heading" size={24}>
        {t(locale, 'cx.verify.heading')}
      </T>
      <T size={15} tint="muted" lh={1.4}>
        {`${t(locale, 'cx.verify.sentTo')} ${spaced(phone)}. ${t(locale, 'cx.verify.expires')}`}
      </T>
      <Pressable accessibilityLabel={t(locale, 'app.code')} onPress={() => input.current?.focus()}>
        <Row gap={8} style={{ justifyContent: 'center', direction: 'ltr' }}>
          {Array.from({ length: LENGTH }, (_, index) => {
            const focused = index === Math.min(code.length, LENGTH - 1);
            return (
              <View
                key={index}
                style={{
                  width: 48,
                  height: 56,
                  borderRadius: 12,
                  borderWidth: focused ? 2 : 1,
                  borderColor: error ? color.dangerStrong : focused ? color.brand : color.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T f="bold" size={22} center>
                  {code[index] ?? ''}
                </T>
              </View>
            );
          })}
        </Row>
        <TextInput
          ref={input}
          value={code}
          onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, LENGTH))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={LENGTH}
          testID={t(locale, 'app.code')}
          accessibilityLabel={t(locale, 'app.code')}
          style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', fontFamily: font.regular }}
        />
      </Pressable>
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Row>
        {wait > 0 ? (
          <T size={14} tint="muted">
            {`${t(locale, 'cx.verify.resendIn')} ${clock}`}
          </T>
        ) : (
          <LinkText label={t(locale, 'app.resend')} onPress={resend} size={14} />
        )}
        <Spacer />
        <LinkText label={t(locale, 'cx.verify.change')} onPress={() => router.back()} size={14} />
      </Row>
      <Notice>{t(locale, 'cx.verify.lock')}</Notice>
      <Spacer />
      <Btn label={t(locale, 'cx.verify.submit')} onPress={verify} disabled={busy || code.length !== LENGTH} />
    </Shell>
  );
}
