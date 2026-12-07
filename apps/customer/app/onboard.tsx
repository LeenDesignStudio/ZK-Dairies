import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { checkArea, loadProducts, onboard, qtyOf, type Product } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { Page } from '../src/frame';
import { fault } from '../src/gate';
import { useLocale } from '../src/locale';

export default function OnboardScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [products, setProducts] = useState<Product[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [qty, setQty] = useState('1');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [start, setStart] = useState(shiftIso(todayIso(), 1));
  const [zone, setZone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadProducts()
      .then(setProducts)
      .catch((caught: unknown) => setError(fault(caught)));
  }, []);

  const product = products[0];
  const point = () => {
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }
    return { latitude, longitude };
  };

  const check = () => {
    const pin = point();
    if (!pin) {
      setError(t(locale, 'app.error'));
      return;
    }
    setError('');
    void checkArea(pin.latitude, pin.longitude)
      .then((found) => setZone(found.name))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const save = () => {
    const pin = point();
    const count = qtyOf(qty);
    if (!pin || !product || count === null || name.trim().length < 2 || address.trim().length < 5) {
      setError(t(locale, 'app.error'));
      return;
    }
    setBusy(true);
    setError('');
    void onboard({
      name,
      phone,
      address,
      lat: pin.latitude,
      lng: pin.longitude,
      productId: product.id,
      qty: count,
      slot,
      startDate: start,
    })
      .then(() => router.replace('/'))
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.onboard')}</Title>
      <Body>{t(locale, 'app.onboardLead')}</Body>
      <Field label={t(locale, 'app.name')} value={name} onChangeText={setName} />
      <Field label={t(locale, 'app.phone')} value={phone} onChangeText={setPhone} keyboard="phone-pad" />
      <Field label={t(locale, 'app.address')} value={address} onChangeText={setAddress} />
      <Field label={t(locale, 'app.lat')} value={lat} onChangeText={setLat} keyboard="decimal-pad" />
      <Field label={t(locale, 'app.lng')} value={lng} onChangeText={setLng} keyboard="decimal-pad" />
      <Button label={t(locale, 'app.check')} onPress={check} />
      {zone.length > 0 ? <Body>{zone}</Body> : null}
      <Body>{product ? `${t(locale, 'app.product')} ${product.name} ${product.unit}` : t(locale, 'app.loading')}</Body>
      <Field label={t(locale, 'app.qty')} value={qty} onChangeText={setQty} keyboard="number-pad" />
      <Button label={slot === 'MORNING' ? t(locale, 'app.morning') : t(locale, 'app.evening')} onPress={() => setSlot(slot === 'MORNING' ? 'EVENING' : 'MORNING')} />
      <Field label={t(locale, 'app.start')} value={start} onChangeText={setStart} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.save')} onPress={save} disabled={busy || !product} />
      <Button label={t(locale, 'app.haveAccount')} onPress={() => router.replace('/')} />
    </Page>
  );
}
