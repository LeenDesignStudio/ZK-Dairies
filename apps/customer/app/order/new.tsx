import { Banner, Btn, Card, Chips, Grow, Photo, Row, Stepper, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { countOf, emptyBasket, MAX_EACH, putInBasket, useBasket } from '../../src/basket';
import { loadAddresses, loadHome, loadPlans, loadProducts, loadSignupReferral, loadStops, placeOrder } from '../../src/client';
import { referralPreview } from '../../src/referral';
import { shiftIso, todayIso } from '../../src/days';
import { orderDays } from '../../src/order-days';
import { Approve, Screen, Section, useAct, useGo, useLoad, useWords } from '../../src/ui';
import { dayText } from '../../src/words';

async function loadAll() {
  const today = todayIso();
  const [home, products, addresses, plans, stops, referral] = await Promise.all([
    loadHome(),
    loadProducts(),
    loadAddresses(),
    loadPlans(),
    loadStops(today, shiftIso(today, 7)),
    // The discount is only shown here. The order still works if it cannot be loaded.
    loadSignupReferral().catch(() => null),
  ]);
  return { home, products, addresses, plans, stops, referral };
}

export default function NewOrderScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const router = useRouter();
  const params = useLocalSearchParams<{ add?: string }>();
  const basket = useBasket();
  const { data, error, offline } = useLoad('order-new', loadAll);
  const [address, setAddress] = useState('');
  const [date, setDate] = useState('');
  const [approving, setApproving] = useState(false);
  const pay = useAct();

  useEffect(() => {
    if (params.add) {
      putInBasket(params.add, 1);
    }
  }, [params.add]);

  if (!data) {
    return <Screen title={w('cust.order.title')} error={error} loading>{null}</Screen>;
  }

  const daysAt = (id: string) => orderDays(data.stops, data.plans, id, data.home.cutoff.from);
  const places = data.addresses.filter((row) => daysAt(row.id).length > 0);
  const place = places.find((row) => row.id === address) ?? places.find((row) => row.isDefault) ?? places[0];
  const days = place ? daysAt(place.id) : [];
  const day = days.includes(date) ? date : (days[0] ?? '');
  const lines = data.products.flatMap((item) => (basket[item.id] ? [{ item, qty: basket[item.id] ?? 0 }] : []));
  const gross = lines.reduce((sum, line) => sum + line.item.price * line.qty, 0);
  const discount = referralPreview(data.referral, lines.map((line) => ({ productId: line.item.id, qty: line.qty, amount: line.item.price * line.qty })));
  const total = gross - discount;
  const count = countOf(basket);
  const low = total > data.home.balance;

  const order = (pin: string) =>
    pay.act(async () => {
      if (!place || !day) {
        return;
      }
      const saved = await placeOrder({ addressId: place.id, date: day, pin, lines: lines.map((line) => ({ productId: line.item.id, qty: line.qty })) });
      setApproving(false);
      emptyBasket();
      router.replace({ pathname: '/order/[id]', params: { id: saved.id, placed: '1' } });
    });

  return (
    <Screen
      title={w('cust.order.title')}
      offline={offline}
      footer={
        place ? (
          <>
            {discount > 0 ? <Txt v="small">{w('cust.order.referralOff', { amount: formatRupees(discount) })}</Txt> : null}
            {count > 0 ? <Txt v="small">{`${count === 1 ? w('cust.order.item') : w('cust.order.items', { count })} · ${w('cust.order.arrives', { date: dayText(locale, day) })}`}</Txt> : null}
            <Row>
              <View style={{ flex: 1 }}>
                <Txt v="h2">{formatRupees(total)}</Txt>
              </View>
              {low ? (
                <Btn label={w('cust.wallet.topUp')} onPress={() => go('/top-up')} />
              ) : (
                <Btn label={w('cust.order.pay')} disabled={count === 0 || offline !== null} onPress={() => setApproving(true)} />
              )}
            </Row>
          </>
        ) : null
      }
    >
      {!place ? (
        <>
          <Banner icon={TriangleAlert} tone="warning" text={w('cust.order.noDay')} />
          <Btn label={w('cust.plans.new')} onPress={() => go('/plan/new')} />
        </>
      ) : (
        <>
          <Section>{w('cust.order.with')}</Section>
          {places.length > 1 ? <Chips options={places.map((row) => ({ value: row.id, label: row.label }))} selected={[place.id]} onToggle={setAddress} /> : null}
          <Chips options={days.map((iso) => ({ value: iso, label: iso === shiftIso(todayIso(), 1) ? `${w('cust.home.tomorrow')} ${dayText(locale, iso)}` : dayText(locale, iso) }))} selected={[day]} onToggle={setDate} />
          {data.products.map((item) => {
            const name = `${item.name} ${item.unit}`;
            const qty = basket[item.id] ?? 0;
            return (
              <Card key={item.id} style={{ padding: 12 }}>
                <Row>
                  <View style={{ width: 56 }}>
                    <Photo uri={item.imageUrl} label={name} height={56} />
                  </View>
                  <Grow>
                    <Txt v="strong">{name}</Txt>
                    <Txt v="small">{w('cust.order.each', { amount: formatRupees(item.price) })}</Txt>
                  </Grow>
                  {qty > 0 ? (
                    <View style={{ width: 128 }}>
                      <Stepper value={qty} min={0} max={MAX_EACH} onChange={(next) => putInBasket(item.id, next)} less={`${w('cust.common.less')} ${name}`} more={`${w('cust.common.more')} ${name}`} />
                    </View>
                  ) : (
                    <Btn small kind="secondary" label={w('cust.order.add')} testID={`add-${item.id}`} onPress={() => putInBasket(item.id, 1)} />
                  )}
                </Row>
              </Card>
            );
          })}
          {low ? <Banner icon={TriangleAlert} tone="warning" text={w('cust.order.low')} /> : null}
        </>
      )}
      <Approve open={approving} onClose={() => setApproving(false)} pinSet={data.home.pinSet} busy={pay.busy} error={pay.error} onPin={order} />
    </Screen>
  );
}
