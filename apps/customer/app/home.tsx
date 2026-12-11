import { t } from '@zk/i18n';
import { AppBar, Badge, Btn, Card, color, Icon, IconBtn, Label, Placeholder, QuickAction, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ApiError } from '../src/api';
import { remember } from '../src/cache';
import { authed, loadHome, loadPlans, loadProducts, skipPlan, type Home, type Plan, type Product } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { fault } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';
import { CustomerTabs, dailyCost, daysOfMilk, fill, qtyText, rupees, slotLabel, toneFor } from '../src/ui';

type Data = { home: Home; plans: Plan[]; products: Product[] };

async function loadAll(token: string): Promise<Data> {
  const [home, plans, products] = await Promise.all([loadHome(token), loadPlans(token), loadProducts()]);
  return { home, plans, products };
}

// App 04 · Home
export default function HomeScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void remember(deviceStore(), 'home.v2', () => authed(loadAll))
      .then((result) => {
        if (active) {
          setData(result.value);
          setCached(result.cached);
        }
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }
        if (caught instanceof ApiError && caught.status === 401) {
          router.replace('/');
          return;
        }
        setError(fault(caught));
      });
    return () => {
      active = false;
    };
  }, [router]);

  const active = data ? data.plans.filter((plan) => plan.status === 'ACTIVE') : [];
  const perDay = data ? dailyCost(data.plans, data.products) : 0;
  const days = data ? daysOfMilk(data.home.balance, perDay) : null;
  const tomorrow = shiftIso(todayIso(), 1);

  const skipTomorrow = () => {
    setBusy(true);
    setError('');
    void authed((token) => Promise.all(active.map((plan) => skipPlan(token, plan.id, tomorrow))))
      .then(() => setSkipped(true))
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const firstName = data ? (data.home.name.split(' ')[0] ?? data.home.name) : t(locale, 'app.loading');

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          greeting={t(locale, 'cx.home.greeting')}
          title={firstName}
          right={<IconBtn icon="bell" label={t(locale, 'cx.home.notifications')} onPress={() => router.push('/notifications')} />}
        />
      }
      footer={<CustomerTabs locale={locale} active="home" />}
    >
      <Row
        gap={8}
        style={{ backgroundColor: color.brand, borderRadius: 18, padding: 18, width: '100%' }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <T size={13} tint="tint">
            {t(locale, 'cx.home.balance')}
          </T>
          <T f="display" size={28} tint="white">
            {data ? rupees(data.home.balance, locale) : '—'}
          </T>
          {days !== null ? (
            <T size={12} tint="tint">
              {fill(locale, 'cx.home.daysOfMilk', { n: days })}
            </T>
          ) : null}
        </View>
        <Btn label={t(locale, 'app.topUp')} kind="white" height={44} full={false} onPress={() => router.push('/topup')} />
      </Row>

      {data?.home.today.map((stop) => (
        <Card key={stop.id}>
          <Row>
            <Label>{`${t(locale, 'cx.home.today')} · ${slotLabel(locale, stop.slot)}`}</Label>
            <Spacer />
            <Badge label={statusLabel(locale, stop.status)} tone={toneFor(stop.status)} />
          </Row>
          <T f="bold" size={18}>
            {qtyText(stop.qty, stop.unit, stop.product)}
          </T>
          {stop.status === 'OUT' || stop.status === 'SCHEDULED' ? (
            <Btn label={t(locale, 'cx.home.trackRider')} kind="soft" icon="pin" height={44} onPress={() => router.push(`/delivery/${stop.id}`)} />
          ) : null}
        </Card>
      ))}

      {data && data.home.today.length === 0 ? (
        <Card>
          <Label>{t(locale, 'cx.home.today')}</Label>
          <T size={14} tint="muted">
            {t(locale, 'app.noDelivery')}
          </T>
        </Card>
      ) : null}

      {data ? (
        <Card>
          <Row>
            <View style={{ flex: 1, gap: 2 }}>
              <Label>{t(locale, 'cx.home.tomorrow')}</Label>
              {active.length > 0 ? (
                <>
                  <T f="bold" size={15}>
                    {active.map((plan) => `${qtyText(plan.qty, plan.unit)} · ${slotLabel(locale, plan.slot).toLowerCase()}`).join(', ')}
                  </T>
                  <T size={12} tint="muted">
                    {skipped ? t(locale, 'cx.home.skipped') : t(locale, 'cx.home.changeUntil')}
                  </T>
                </>
              ) : (
                <T size={13} tint="muted">
                  {t(locale, 'cx.home.noPlan')}
                </T>
              )}
            </View>
            {active.length > 0 && !skipped ? (
              <Btn label={t(locale, 'cx.home.skipDay')} kind="secondary" height={44} full={false} disabled={busy} onPress={skipTomorrow} />
            ) : null}
          </Row>
        </Card>
      ) : null}

      <Row gap={10}>
        <QuickAction icon="plus" label={t(locale, 'cx.home.addOn')} onPress={() => router.push('/shop')} />
        <QuickAction icon="pause" label={t(locale, 'app.pause')} onPress={() => router.push('/subscriptions')} />
        <QuickAction icon="plane" label={t(locale, 'app.vacation')} onPress={() => router.push({ pathname: '/subscriptions', params: { sheet: 'vacation' } })} />
        <QuickAction icon="chat" label={t(locale, 'cx.home.support')} onPress={() => router.push('/support')} />
      </Row>

      {data && data.products.length > 0 ? (
        <View style={{ gap: 8 }}>
          <Label>{t(locale, 'cx.home.addTomorrow')}</Label>
          <Row gap={10} align="stretch">
            {data.products.slice(0, 3).map((product) => (
              <Pressable
                key={product.id}
                accessibilityRole="button"
                accessibilityLabel={`${t(locale, 'cx.home.add')} ${product.name} ${product.unit}`}
                onPress={() => router.push({ pathname: '/shop', params: { product: product.id } })}
                style={{ flex: 1, backgroundColor: color.white, borderWidth: 1, borderColor: color.line, borderRadius: 14, padding: 10, gap: 6 }}
              >
                <Placeholder label={t(locale, 'cx.home.photo')} height={56} />
                <T f="bold" size={13} lines={2}>
                  {`${product.name} ${product.unit}`}
                </T>
                <T size={12} tint="muted">
                  {rupees(product.price, locale)}
                </T>
                <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: color.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="plus" size={16} tint="brand" />
                </View>
              </Pressable>
            ))}
          </Row>
        </View>
      ) : null}

      {cached ? (
        <T size={12} tint="muted" center>
          {t(locale, 'app.cached')}
        </T>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
