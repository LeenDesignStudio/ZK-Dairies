import { t } from '@zk/i18n';
import { AppBar, Btn, Input, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { requestCode } from '../src/api';
import { useLocale } from '../src/locale';

/** Accepts 3001234567, 03001234567 or +923001234567 and returns the 10 digits after +92. */
function localDigits(text: string): string {
  const digits = text.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

// App 02 · Phone login
export default function LoginScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const digits = localDigits(phone);
  const ready = digits.length === 10;

  const send = () => {
    const full = `+92${digits}`;
    setBusy(true);
    setError('');
    void requestCode(full)
      .then(() => {
        router.push({ pathname: '/code', params: { phone: full } });
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : t(locale, 'app.error'));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Shell
      locale={locale}
      tone="white"
      padX={24}
      gap={16}
      bar={<AppBar title={t(locale, 'cx.login.title')} onBack={() => router.back()} backLabel={t(locale, 'app.back')} />}
    >
      <T f="heading" size={24}>
        {t(locale, 'cx.login.heading')}
      </T>
      <T size={15} tint="muted" lh={1.4}>
        {t(locale, 'cx.login.lead')}
      </T>
      <Input
        label={t(locale, 'cx.login.mobile')}
        prefix="+92"
        value={phone}
        onChangeText={setPhone}
        placeholder="300 123 4567"
        keyboard="phone-pad"
        maxLength={14}
        autoFocus
        error={error.length > 0 ? error : undefined}
        hint={phone.length > 0 && !ready ? t(locale, 'cx.login.hint') : undefined}
      />
      <Spacer />
      <T size={12} tint="muted" center>
        {t(locale, 'cx.login.terms')}
      </T>
      <Btn label={t(locale, 'app.sendCode')} onPress={send} disabled={busy || !ready} />
    </Shell>
  );
}
