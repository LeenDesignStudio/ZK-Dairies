import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { Linking, Text } from 'react-native';
import { remember } from '../src/cache';
import { addAddress, authed, loadAddresses, type Address } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';

export default function AddressesScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [rows, setRows] = useState<Address[]>([]);
  const [label, setLabel] = useState('');
  const [text, setText] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');
  const [cached, setCached] = useState(false);

  const reload = () => {
    void remember(deviceStore(), 'addresses', () => authed(loadAddresses))
      .then((result) => {
        setRows(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void remember(deviceStore(), 'addresses', () => authed(loadAddresses))
      .then((result) => {
        if (!active) {
          return;
        }
        setRows(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const save = () => {
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!token || label.trim().length === 0 || text.trim().length < 5 || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setError(t(locale, 'app.error'));
      return;
    }
    setError('');
    void authed((access) => addAddress(access, { label, text, lat: latitude, lng: longitude, instructions }))
      .then(() => {
        setLabel('');
        setText('');
        setInstructions('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.addresses')}</Title>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      {rows.map((row) => (
        <Text
          key={row.id}
          style={{ fontSize: 18, color: '#0F1B2D', marginBottom: 12 }}
          onPress={() => void Linking.openURL(`https://maps.google.com/?q=${row.lat},${row.lng}`)}
        >
          {`${row.label} · ${row.text} · ${row.zone}${row.instructions.length > 0 ? ` · ${row.instructions}` : ''}`}
        </Text>
      ))}
      <Field label={t(locale, 'app.label')} value={label} onChangeText={setLabel} />
      <Field label={t(locale, 'app.address')} value={text} onChangeText={setText} />
      <Field label={t(locale, 'app.lat')} value={lat} onChangeText={setLat} keyboard="decimal-pad" />
      <Field label={t(locale, 'app.lng')} value={lng} onChangeText={setLng} keyboard="decimal-pad" />
      <Field label={t(locale, 'app.instructions')} value={instructions} onChangeText={setInstructions} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.save')} onPress={save} />
      <Back locale={locale} />
    </Page>
  );
}
