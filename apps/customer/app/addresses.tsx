import { t } from '@zk/i18n';
import { AppBar, Btn, Card, color, Icon, Input, Row, Shell, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { addAddress, authed, loadAddresses } from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';

// Delivery addresses, reached from Account and New plan
export default function AddressesScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data: rows, error: loadError, reload } = useAuthed(loadAddresses);
  const [label, setLabel] = useState('');
  const [text, setText] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const latitude = Number(lat);
  const longitude = Number(lng);
  const ready =
    label.trim().length > 0 &&
    text.trim().length >= 5 &&
    lat.length > 0 &&
    lng.length > 0 &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const save = () => {
    setBusy(true);
    setError('');
    void authed((token) =>
      addAddress(token, { label, text, lat: latitude, lng: longitude, instructions }),
    )
      .then(() => {
        setLabel('');
        setText('');
        setLat('');
        setLng('');
        setInstructions('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'app.nav.addresses')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      {rows?.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="link"
          onPress={() => void Linking.openURL(`https://maps.google.com/?q=${row.lat},${row.lng}`)}
        >
          <Card>
            <Row gap={12} align="flex-start">
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: color.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="pin" size={18} tint="brand" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T f="semibold" size={15}>
                  {row.zone.length > 0 ? `${row.label} · ${row.zone}` : row.label}
                </T>
                <T size={13} tint="muted">
                  {row.text}
                </T>
                {row.instructions.length > 0 ? (
                  <T size={12} tint="faint">
                    {row.instructions}
                  </T>
                ) : null}
              </View>
            </Row>
          </Card>
        </Pressable>
      ))}
      <Card>
        <T f="bold" size={15}>
          {t(locale, 'cx.addr.new')}
        </T>
        <Input
          label={t(locale, 'app.label')}
          value={label}
          onChangeText={setLabel}
          placeholder="Home"
        />
        <Input label={t(locale, 'app.address')} value={text} onChangeText={setText} multiline />
        <Row gap={10} align="flex-start">
          <View style={{ flex: 1 }}>
            <Input
              label={t(locale, 'app.lat')}
              value={lat}
              onChangeText={setLat}
              keyboard="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={t(locale, 'app.lng')}
              value={lng}
              onChangeText={setLng}
              keyboard="decimal-pad"
            />
          </View>
        </Row>
        <Input
          label={t(locale, 'app.instructions')}
          value={instructions}
          onChangeText={setInstructions}
        />
        <Btn label={t(locale, 'app.save')} icon="plus" disabled={busy || !ready} onPress={save} />
      </Card>
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
    </Shell>
  );
}
