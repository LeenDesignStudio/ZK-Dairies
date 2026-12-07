import { formatPaisa } from '@zk/shared';
import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { deviceConfirmed } from '../src/biometric';
import { authed, loadAddresses, loadProducts, placeOrder, qtyOf, type Address, type Product } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { useLocale } from '../src/locale';
import { readDevicePin } from '../src/pin';

export default function ShopScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [products, setProducts] = useState<Product[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [picked, setPicked] = useState('');
  const [qty, setQty] = useState('1');
  const [date, setDate] = useState(shiftIso(todayIso(), 1));
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void Promise.all([loadProducts(), authed(loadAddresses)])
      .then(([catalog, places]) => {
        if (!active) {
          return;
        }
        setProducts(catalog);
        setAddresses(places);
        const first = catalog[0];
        if (first) {
          setPicked(first.id);
        }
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

  const product = products.find((item) => item.id === picked) ?? products[0];
  const address = addresses[0];

  const pay = (secret: string) => {
    const count = qtyOf(qty);
    if (!token || !product || !address || count === null || secret.length < 4) {
      setError(t(locale, 'app.pinLead'));
      return;
    }
    setError('');
    setDone('');
    void authed((access) => placeOrder(access, { addressId: address.id, date, pin: secret, lines: [{ productId: product.id, qty: count }] }))
      .then(() => setDone(t(locale, 'app.orders')))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const confirm = () => {
    void deviceConfirmed(t(locale, 'app.confirmPay')).then(async (ok) => {
      if (!ok) {
        pay(pin);
        return;
      }
      const saved = await readDevicePin();
      pay(saved ?? pin);
    });
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.shop')}</Title>
      <Body>{address ? address.label : t(locale, 'app.nav.addresses')}</Body>
      {products.map((item) => (
        <Button key={item.id} label={`${item.name} ${item.unit} ${formatPaisa(item.price, locale)}`} onPress={() => setPicked(item.id)} />
      ))}
      <Field label={t(locale, 'app.qty')} value={qty} onChangeText={setQty} keyboard="number-pad" />
      <Field label={t(locale, 'app.start')} value={date} onChangeText={setDate} />
      <Body>{t(locale, 'app.pinLead')}</Body>
      <Field label={t(locale, 'app.pin')} value={pin} onChangeText={setPin} keyboard="number-pad" secure />
      {error.length > 0 ? <Body>{error}</Body> : null}
      {done.length > 0 ? <Body>{done}</Body> : null}
      <Button label={t(locale, 'app.confirmPay')} onPress={confirm} disabled={!product || !address} />
      {addresses.length === 0 ? <Body>{t(locale, 'app.empty')}</Body> : null}
      <Back locale={locale} />
    </Page>
  );
}
