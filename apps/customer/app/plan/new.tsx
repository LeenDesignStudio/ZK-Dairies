import { Btn, Card, Chips, KeyValue, Picker, RadioCard, Segmented, Sheet, Stepper, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useRouter } from 'expo-router';
import { CalendarDays, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { addPlan, loadAddresses, loadHome, loadProducts, type Slot } from '../../src/client';
import { DaySheet } from '../../src/month';
import { Fault, Screen, useAct, useGo, useLoad, useWords } from '../../src/ui';
import { Weekdays } from '../../src/weekdays';
import { dayText, slotText } from '../../src/words';

async function loadAll() {
  const [home, addresses, products] = await Promise.all([loadHome(), loadAddresses(), loadProducts()]);
  return { from: home.cutoff.from, addresses, milk: products.filter((item) => !item.addon) };
}

export default function NewPlanScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const go = useGo();
  const { data, error, offline } = useLoad('new-plan', loadAll);
  const [addressId, setAddress] = useState<string | null>(null);
  const [productId, setProduct] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [picked, setSlot] = useState<Slot>('MORNING');
  const [days, setDays] = useState([1, 2, 3, 4, 5, 6, 7]);
  const [date, setDate] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'address' | 'date' | null>(null);
  const save = useAct();

  const address = data?.addresses.find((row) => row.id === addressId) ?? data?.addresses.find((row) => row.isDefault) ?? data?.addresses[0];
  const product = data?.milk.find((row) => row.id === productId) ?? data?.milk[0];
  const slots = (address?.slots ?? []).map((item) => (item === 'EVENING' ? ('EVENING' as const) : ('MORNING' as const)));
  const slot = slots.includes(picked) ? picked : (slots[0] ?? 'MORNING');
  const start = date ?? data?.from ?? '';

  return (
    <Screen
      title={w('cust.plans.new')}
      error={error}
      loading={!data}
      offline={offline}
      footer={
        <Btn
          label={w('cust.new.submit')}
          disabled={save.busy || offline !== null || !address || !product || days.length === 0}
          onPress={() =>
            save.act(async () => {
              if (address && product) {
                await addPlan({ addressId: address.id, productId: product.id, qty, slot, days, startDate: start });
                router.replace('/plans');
              }
            })
          }
        />
      }
    >
      <Picker label={w('cust.new.deliverTo')} value={address?.text ?? w('cust.address.add')} icon={ChevronDown} onPress={() => (address ? setSheet('address') : go('/address'))} />
      <View style={{ gap: 6 }}>
        <Txt v="label">{w('cust.new.product')}</Txt>
        {data?.milk.map((item) => (
          <RadioCard key={item.id} selected={item.id === product?.id} onPress={() => setProduct(item.id)} title={`${item.name} ${item.unit}`} detail={formatRupees(item.price)} />
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <Txt v="label">{w('cust.new.perDay')}</Txt>
        <Stepper value={qty} onChange={setQty} less={w('cust.common.less')} more={w('cust.common.more')} />
      </View>
      <Segmented label={w('cust.plans.slot')} options={slots.map((item) => ({ value: item, label: slotText(locale, item) }))} value={slot} onChange={setSlot} />
      <Weekdays value={days} onChange={setDays} />
      {start ? <Picker label={w('cust.new.start')} value={dayText(locale, start)} icon={CalendarDays} onPress={() => setSheet('date')} /> : null}
      <Card>
        <KeyValue label={w('cust.new.cost')} value={w('cust.new.week', { amount: formatRupees((product?.price ?? 0) * qty * days.length) })} />
      </Card>
      <Fault text={save.error} />
      {sheet === 'date' && data ? <DaySheet open onClose={() => setSheet(null)} title={w('cust.new.start')} value={start} min={data.from} onPick={setDate} /> : null}
      <Sheet open={sheet === 'address'} onClose={() => setSheet(null)} title={w('cust.new.deliverTo')} locale={locale} closeLabel={w('cust.common.close')}>
        {data?.addresses.map((row) => (
          <RadioCard
            key={row.id}
            selected={row.id === address?.id}
            title={row.label}
            detail={row.text}
            onPress={() => {
              setAddress(row.id);
              setSheet(null);
            }}
          />
        ))}
        <Chips
          options={[{ value: 'add', label: w('cust.address.add') }]}
          selected={[]}
          onToggle={() => {
            setSheet(null);
            go('/address');
          }}
        />
      </Sheet>
    </Screen>
  );
}
