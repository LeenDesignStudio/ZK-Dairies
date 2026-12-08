import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { remember } from '../src/cache';
import { addPlan, authed, loadAddresses, loadPlans, loadProducts, pausePlan, qtyOf, resumePlan, skipPlan, vacationPlan, type Address, type Plan, type Product } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';

export default function SubscriptionsScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [qty, setQty] = useState('1');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [start, setStart] = useState(shiftIso(todayIso(), 1));
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(shiftIso(todayIso(), 7));
  const [error, setError] = useState('');
  const [cached, setCached] = useState(false);

  const reload = () => {
    if (!token) {
      return;
    }
    void remember(deviceStore(), 'plans', () => authed(loadPlans))
      .then((result) => {
        setPlans(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void Promise.all([remember(deviceStore(), 'plans', () => authed(loadPlans)), authed(loadAddresses), loadProducts()])
      .then(([saved, places, catalog]) => {
        if (!active) {
          return;
        }
        setPlans(saved.value);
        setCached(saved.cached);
        setAddresses(places);
        setProducts(catalog);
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

  const run = (work: (access: string) => Promise<unknown>) => {
    setError('');
    void authed(work).then(reload).catch((caught: unknown) => setError(fault(caught)));
  };

  const save = () => {
    const address = addresses[0];
    const product = products[0];
    const count = qtyOf(qty);
    if (!token || !address || !product || count === null) {
      setError(t(locale, 'app.error'));
      return;
    }
    run((access) => addPlan(access, { addressId: address.id, productId: product.id, qty: count, slot, startDate: start }));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.subscriptions')}</Title>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      {plans.length === 0 ? <Body>{t(locale, 'app.empty')}</Body> : null}
      {plans.map((plan) => (
        <Text key={plan.id} style={{ fontSize: 18, color: '#0E2218', marginBottom: 8 }}>
          {`${plan.product} ${plan.unit} · ${plan.qty} · ${plan.slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning')} · ${plan.address} · ${statusLabel(locale, plan.status)}`}
        </Text>
      ))}
      {token
        ? plans.map((plan) => (
            <Button key={`pause-${plan.id}`} label={`${t(locale, 'app.pause')} ${plan.product}`} onPress={() => run((access) => pausePlan(access, plan.id))} />
          ))
        : null}
      {token
        ? plans.map((plan) => (
            <Button key={`resume-${plan.id}`} label={`${t(locale, 'app.resume')} ${plan.product}`} onPress={() => run((access) => resumePlan(access, plan.id))} />
          ))
        : null}
      {token
        ? plans.map((plan) => (
            <Button
              key={`skip-${plan.id}`}
              label={`${t(locale, 'app.skip')} ${plan.product}`}
              onPress={() => run((access) => skipPlan(access, plan.id, shiftIso(todayIso(), 1)))}
            />
          ))
        : null}
      <Field label={t(locale, 'app.from')} value={from} onChangeText={setFrom} />
      <Field label={t(locale, 'app.to')} value={to} onChangeText={setTo} />
      {token
        ? plans.map((plan) => (
            <Button key={`away-${plan.id}`} label={`${t(locale, 'app.vacation')} ${plan.product}`} onPress={() => run((access) => vacationPlan(access, plan.id, from, to))} />
          ))
        : null}
      <Body>{t(locale, 'app.product')}</Body>
      <Field label={t(locale, 'app.qty')} value={qty} onChangeText={setQty} keyboard="number-pad" />
      <Button label={slot === 'MORNING' ? t(locale, 'app.morning') : t(locale, 'app.evening')} onPress={() => setSlot(slot === 'MORNING' ? 'EVENING' : 'MORNING')} />
      <Field label={t(locale, 'app.start')} value={start} onChangeText={setStart} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.save')} onPress={save} />
      <Back locale={locale} />
    </Page>
  );
}
