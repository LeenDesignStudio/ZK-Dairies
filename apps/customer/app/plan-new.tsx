import { t } from '@zk/i18n';
import { AppBar, Btn, color, Icon, Radio, Row, Segmented, Shell, Spacer, Stepper, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addPlan, authed, loadAddresses, loadProducts } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { DateField } from '../src/pieces';
import { rupees } from '../src/ui';

type Slot = 'MORNING' | 'EVENING';

async function loadAll(token: string) {
  const [addresses, products] = await Promise.all([loadAddresses(token), loadProducts()]);
  return { addresses, products };
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function FieldLabel({ children }: { children: string }) {
  return (
    <T f="semibold" size={12} tint="label">
      {children}
    </T>
  );
}

// App 07 · New plan
export default function NewPlanScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error: loadError } = useAuthed(loadAll);
  const tomorrow = shiftIso(todayIso(), 1);
  const [addressIndex, setAddressIndex] = useState(0);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState(1);
  const [slot, setSlot] = useState<Slot>('MORNING');
  const [start, setStart] = useState(tomorrow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const addresses = data?.addresses ?? [];
  const address = addresses[addressIndex];
  const products = data?.products ?? [];
  const milk = products.filter((product) => /milk/i.test(product.name)).slice(0, 2);
  const choices = milk.length > 0 ? milk : products.slice(0, 2);
  const product = choices.find((item) => item.id === productId) ?? choices[0];
  const weekly = product ? product.price * qty * 7 : 0;

  const submit = () => {
    if (!address || !product) {
      return;
    }
    setBusy(true);
    setError('');
    void authed((token) => addPlan(token, { addressId: address.id, productId: product.id, qty, slot, startDate: start }))
      .then(() => router.replace('/subscriptions'))
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      gap={16}
      bar={<AppBar title={t(locale, 'cx.newPlan.title')} onBack={() => router.back()} backLabel={t(locale, 'app.back')} />}
    >
      <View style={{ gap: 4 }}>
        <FieldLabel>{t(locale, 'cx.newPlan.deliverTo')}</FieldLabel>
        <Pressable
          accessibilityRole="button"
          onPress={() => (addresses.length > 1 ? setAddressIndex((addressIndex + 1) % addresses.length) : router.push('/addresses'))}
          style={{
            height: 44,
            borderWidth: 1,
            borderColor: color.border,
            borderRadius: 10,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: color.white,
          }}
        >
          <View style={{ flex: 1 }}>
            <T size={15} lines={1} tint={address ? 'ink' : 'faint'}>
              {address ? address.text || address.label : t(locale, 'cx.newPlan.noAddress')}
            </T>
          </View>
          <Icon name="pin" size={18} tint="ink" />
        </Pressable>
      </View>

      <View style={{ gap: 6 }}>
        <FieldLabel>{t(locale, 'cx.newPlan.product')}</FieldLabel>
        <Row gap={10}>
          {choices.map((item) => (
            <View key={item.id} style={{ flex: 1 }}>
              <Radio on={item.id === product?.id} title={item.unit || item.name} detail={rupees(item.price, locale)} onPress={() => setProductId(item.id)} />
            </View>
          ))}
        </Row>
      </View>

      <View style={{ gap: 4 }}>
        <FieldLabel>{t(locale, 'cx.newPlan.perDay')}</FieldLabel>
        <Stepper value={qty} onChange={setQty} />
      </View>

      <View style={{ gap: 4 }}>
        <FieldLabel>{t(locale, 'cx.plans.slot')}</FieldLabel>
        <Segmented
          options={[
            { value: 'MORNING', label: t(locale, 'cx.newPlan.morning') },
            { value: 'EVENING', label: t(locale, 'cx.newPlan.evening') },
          ]}
          value={slot}
          onChange={setSlot}
        />
      </View>

      <View style={{ gap: 6 }}>
        <FieldLabel>{t(locale, 'cx.newPlan.days')}</FieldLabel>
        <Row style={{ justifyContent: 'space-between' }}>
          {WEEK.map((day, index) => (
            <View key={index} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color.brand, alignItems: 'center', justifyContent: 'center' }}>
              <T f="bold" size={14} tint="white" center>
                {day}
              </T>
            </View>
          ))}
        </Row>
        <T size={12} tint="muted">
          {t(locale, 'cx.newPlan.daysNote')}
        </T>
      </View>

      <Row>
        <DateField locale={locale} label={t(locale, 'app.start')} value={start} first={tomorrow} onChange={setStart} />
      </Row>

      <Spacer />
      <Row>
        <T size={14} tint="muted">
          {t(locale, 'cx.newPlan.cost')}
        </T>
        <Spacer />
        <T f="bold" size={15}>
          {`${rupees(weekly, locale)} ${t(locale, 'cx.newPlan.perWeek')}`}
        </T>
      </Row>
      {error.length > 0 || loadError.length > 0 ? (
        <T size={13} tint="danger">
          {error || loadError}
        </T>
      ) : null}
      <Btn label={t(locale, 'cx.newPlan.submit')} disabled={busy || !address || !product} onPress={submit} />
    </Shell>
  );
}
