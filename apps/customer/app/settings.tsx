import { t } from '@zk/i18n';
import { AppBar, Btn, Card, Input, Notice, Row, Shell, T, Toggle } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { authed, loadHome, setNotify, setPin } from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { saveDevicePin } from '../src/pin';

type Channel = 'push' | 'sms' | 'whatsapp';

// Notification channels and payment PIN, reached from Account
export default function SettingsScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data: home, error: loadError, reload } = useAuthed(loadHome);
  const [current, setCurrent] = useState('');
  const [pin, setPinValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const flip = (key: Channel, on: boolean) => {
    if (!home) {
      return;
    }
    setError('');
    void authed((token) => setNotify(token, { ...home.notify, [key]: on }))
      .then(reload)
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const savePin = () => {
    setBusy(true);
    setError('');
    setNotice('');
    void authed((token) => setPin(token, pin, home?.pinSet ? current : undefined))
      .then(() => saveDevicePin(pin))
      .then(() => {
        setNotice(t(locale, 'cx.set.pinSaved'));
        setPinValue('');
        setCurrent('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const channels: { key: Channel; label: string }[] = [
    { key: 'push', label: t(locale, 'cx.set.push') },
    { key: 'sms', label: t(locale, 'cx.set.sms') },
    { key: 'whatsapp', label: t(locale, 'cx.set.whatsapp') },
  ];
  const pinValid = /^\d{4,6}$/.test(pin) && (!home?.pinSet || /^\d{4,6}$/.test(current));

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'cx.set.title')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <Card gap={0}>
        <T f="bold" size={15} style={{ marginBottom: 6 }}>
          {t(locale, 'cx.set.channels')}
        </T>
        {channels.map((channel) => (
          <Row key={channel.key} style={{ paddingVertical: 10 }}>
            <View style={{ flex: 1 }}>
              <T size={14}>{channel.label}</T>
            </View>
            <Toggle
              on={home?.notify[channel.key] ?? false}
              onChange={(on) => flip(channel.key, on)}
              label={channel.label}
            />
          </Row>
        ))}
      </Card>
      <Card>
        <T f="bold" size={15}>
          {t(locale, 'cx.set.pin')}
        </T>
        <T size={13} tint="muted" lh={1.4}>
          {t(locale, 'cx.set.pinLead')}
        </T>
        {home?.pinSet ? (
          <Input
            label={t(locale, 'cx.set.current')}
            value={current}
            onChangeText={setCurrent}
            keyboard="number-pad"
            secure
            maxLength={6}
          />
        ) : null}
        <Input
          label={t(locale, 'cx.set.newPin')}
          value={pin}
          onChangeText={setPinValue}
          keyboard="number-pad"
          secure
          maxLength={6}
        />
        <Btn
          label={t(locale, 'cx.set.savePin')}
          icon="lock"
          disabled={busy || !pinValid}
          onPress={savePin}
        />
      </Card>
      {notice.length > 0 ? (
        <Notice>
          <T size={13} tint="dark">
            {notice}
          </T>
        </Notice>
      ) : null}
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
    </Shell>
  );
}
