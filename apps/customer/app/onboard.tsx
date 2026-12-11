import { t } from '@zk/i18n';
import {
  AppBar,
  Btn,
  Card,
  Input,
  LinkText,
  Notice,
  Radio,
  Row,
  Segmented,
  Shell,
  Spacer,
  Stepper,
  T,
} from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { checkArea, loadProducts, onboard, type Product } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { fault } from '../src/gate';
import { useLocale } from '../src/locale';
import { DateField } from '../src/pieces';
import { rupees } from '../src/ui';

type Slot = 'MORNING' | 'EVENING';

// Sign-up: details, delivery point, first plan
export default function OnboardScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [qty, setQty] = useState(1);
  const [slot, setSlot] = useState<Slot>('MORNING');
  const [start, setStart] = useState(shiftIso(todayIso(), 1));
  const [zone, setZone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadProducts()
      .then((rows) => {
        setProducts(rows);
        const milk = rows.find((row) => /milk/i.test(row.name)) ?? rows[0];
        setProductId(milk?.id ?? '');
      })
      .catch((caught: unknown) => setError(fault(caught)));
  }, []);

  const latitude = Number(lat);
  const longitude = Number(lng);
  const located =
    lat.length > 0 && lng.length > 0 && Number.isFinite(latitude) && Number.isFinite(longitude);
  const ready =
    located &&
    productId.length > 0 &&
    name.trim().length >= 2 &&
    address.trim().length >= 5 &&
    phone.trim().length >= 10;
  const choices = products.filter((row) => /milk/i.test(row.name)).slice(0, 3);
  const shown = choices.length > 0 ? choices : products.slice(0, 3);

  const check = () => {
    setError('');
    setZone('');
    void checkArea(latitude, longitude)
      .then((found) => setZone(found.name))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const save = () => {
    setBusy(true);
    setError('');
    void onboard({
      name,
      phone,
      address,
      lat: latitude,
      lng: longitude,
      productId,
      qty,
      slot,
      startDate: start,
    })
      .then(() => router.replace('/login'))
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'app.onboard')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <T size={14} tint="muted" lh={1.4}>
        {t(locale, 'app.onboardLead')}
      </T>
      <Card>
        <Input label={t(locale, 'app.name')} value={name} onChangeText={setName} />
        <Input
          label={t(locale, 'app.phone')}
          value={phone}
          onChangeText={setPhone}
          keyboard="phone-pad"
          placeholder="+92 300 1234567"
        />
        <Input
          label={t(locale, 'app.address')}
          value={address}
          onChangeText={setAddress}
          multiline
        />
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
        <Btn
          label={t(locale, 'app.check')}
          icon="pin"
          kind="soft"
          height={44}
          disabled={!located}
          onPress={check}
        />
        {zone.length > 0 ? (
          <Notice>
            <T size={13} tint="dark">
              {zone}
            </T>
          </Notice>
        ) : null}
      </Card>
      <View style={{ gap: 8 }}>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'app.product')}
        </T>
        {shown.map((product) => (
          <Radio
            key={product.id}
            on={product.id === productId}
            title={product.name}
            detail={product.unit}
            right={
              <T f="semibold" size={14}>
                {rupees(product.price, locale)}
              </T>
            }
            onPress={() => setProductId(product.id)}
          />
        ))}
      </View>
      <Row>
        <T f="semibold" size={14}>
          {t(locale, 'app.qty')}
        </T>
        <Spacer />
        <Stepper value={qty} onChange={setQty} min={1} max={10} />
      </Row>
      <Segmented
        value={slot}
        onChange={setSlot}
        options={[
          { value: 'MORNING', label: t(locale, 'app.morning') },
          { value: 'EVENING', label: t(locale, 'app.evening') },
        ]}
      />
      <DateField
        locale={locale}
        label={t(locale, 'app.start')}
        value={start}
        first={shiftIso(todayIso(), 1)}
        onChange={setStart}
      />
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Btn label={t(locale, 'app.save')} disabled={busy || !ready} onPress={save} />
      <View style={{ alignItems: 'center' }}>
        <LinkText
          label={t(locale, 'app.haveAccount')}
          size={14}
          onPress={() => router.replace('/login')}
        />
      </View>
    </Shell>
  );
}
