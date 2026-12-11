import { t } from '@zk/i18n';
import { AppBar, Btn, color, Placeholder, Row, Segmented, Shell, Spacer, Stepper, T } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { deviceConfirmed } from '../src/biometric';
import { authed, loadAddresses, loadHome, loadProducts, placeOrder } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { readDevicePin } from '../src/pin';
import { DayPicker, dayLabel, PinSheet } from '../src/pieces';
import { fill, rupees } from '../src/ui';

async function loadAll(token: string) {
  const [products, addresses, home] = await Promise.all([loadProducts(), loadAddresses(token), loadHome(token)]);
  return { products, addresses, home };
}

// App 09 · Add-on order
export default function ShopScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ product?: string }>();
  const { data, error: loadError } = useAuthed(loadAll);
  const tomorrow = shiftIso(todayIso(), 1);
  const [date, setDate] = useState(tomorrow);
  const [picking, setPicking] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [askPin, setAskPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof params.product === 'string' && params.product.length > 0) {
      setCart((current) => (current[params.product as string] ? current : { ...current, [params.product as string]: 1 }));
    }
  }, [params.product]);

  const products = data?.products ?? [];
  const address = data?.addresses[0];
  const lines = products.filter((product) => (cart[product.id] ?? 0) > 0).map((product) => ({ product, qty: cart[product.id] ?? 0 }));
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const total = lines.reduce((sum, line) => sum + line.qty * line.product.price, 0);

  const pay = (pin: string) => {
    if (!address || lines.length === 0 || !data) {
      return;
    }
    setBusy(true);
    setError('');
    void authed((token) =>
      placeOrder(token, { addressId: address.id, date, pin, lines: lines.map((line) => ({ productId: line.product.id, qty: line.qty })) }),
    )
      .then((order) => {
        setAskPin(false);
        router.replace({
          pathname: '/order-done',
          params: {
            id: order.id,
            total: String(order.total),
            before: String(data.home.balance),
            date,
            items: lines.map((line) => `${line.qty > 1 ? `${line.qty} × ` : ''}${line.product.name} ${line.product.unit}`).join(', '),
          },
        });
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const confirm = () => {
    void deviceConfirmed(t(locale, 'app.confirmPay')).then(async (ok) => {
      const saved = ok ? await readDevicePin() : null;
      if (saved) {
        pay(saved);
        return;
      }
      setAskPin(true);
    });
  };

  return (
    <Shell locale={locale} gap={12} bar={<AppBar title={t(locale, 'cx.shop.title')} onBack={() => router.back()} backLabel={t(locale, 'app.back')} />}>
      <View style={{ gap: 4 }}>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'cx.shop.deliverWith')}
        </T>
        <Segmented
          options={[
            { value: 'tomorrow', label: fill(locale, 'cx.shop.tomorrow', { date: dayLabel(locale, tomorrow, false) }) },
            { value: 'pick', label: date === tomorrow ? t(locale, 'cx.date.pick') : dayLabel(locale, date) },
          ]}
          value={date === tomorrow ? 'tomorrow' : 'pick'}
          onChange={(value) => (value === 'tomorrow' ? setDate(tomorrow) : setPicking(true))}
        />
      </View>

      {products.map((product) => {
        const qty = cart[product.id] ?? 0;
        return (
          <Row key={product.id} gap={12} style={{ backgroundColor: color.white, borderWidth: 1, borderColor: color.line, borderRadius: 14, padding: 10 }}>
            <View style={{ width: 56 }}>
              <Placeholder label={t(locale, 'cx.home.photo')} height={56} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T f="bold" size={15} lines={1}>
                {`${product.name} ${product.unit}`}
              </T>
              <T size={12} tint="muted">
                {fill(locale, 'cx.shop.each', { price: rupees(product.price, locale) })}
              </T>
            </View>
            {qty > 0 ? (
              <View style={{ width: 128 }}>
                <Stepper value={qty} min={0} onChange={(value) => setCart({ ...cart, [product.id]: value })} />
              </View>
            ) : (
              <Btn
                label={t(locale, 'cx.home.add')}
                icon="plus"
                kind="soft"
                height={36}
                full={false}
                style={{ borderRadius: 8 }}
                onPress={() => setCart({ ...cart, [product.id]: 1 })}
              />
            )}
          </Row>
        );
      })}

      {data && !address ? (
        <T size={13} tint="warning">
          {t(locale, 'cx.shop.noAddress')}
        </T>
      ) : null}
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
      <Spacer />

      {count > 0 ? (
        <View style={{ backgroundColor: color.ink, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, gap: 8 }}>
          <T size={13} tint="border">
            {fill(locale, count === 1 ? 'cx.shop.items' : 'cx.shop.itemsMany', { n: count })}
          </T>
          <Row>
            <T f="bold" size={20} tint="white">
              {rupees(total, locale)}
            </T>
            <Spacer />
            <Btn label={t(locale, 'cx.shop.pay')} icon="wallet" kind="white" height={44} full={false} disabled={busy || !address} onPress={confirm} />
          </Row>
        </View>
      ) : null}

      {picking ? (
        <DayPicker
          locale={locale}
          title={t(locale, 'cx.date.pick')}
          first={tomorrow}
          days={14}
          value={date}
          onClose={() => setPicking(false)}
          onPick={(iso) => {
            setDate(iso);
            setPicking(false);
          }}
        />
      ) : null}
      {askPin ? <PinSheet locale={locale} busy={busy} error={error} onSubmit={pay} onClose={() => setAskPin(false)} /> : null}
    </Shell>
  );
}
