import { Banner, Btn, Chips, Input, RadioCard, Row, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgePercent } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { checkPromo, loadHome, rupeesToPaisa, startTopUp, type Gateway, type Promo } from '../src/client';
import { keepPayment } from '../src/payment';
import { Approve, Fault, Screen, Section, useAct, useLoad, useWords } from '../src/ui';

const AMOUNTS = ['1000', '3000', '5000', '10000'] as const;
const LEAST = 10_000;

export default function TopUpScreen() {
  const { w } = useWords();
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string }>();
  const { data, error, offline } = useLoad('home', loadHome);
  const [rupees, setRupees] = useState('3000');
  const [method, setMethod] = useState<Gateway | 'bank'>('jazzcash');
  const [code, setCode] = useState(params.code ?? '');
  const [promo, setPromo] = useState<Promo | null>(null);
  const [approving, setApproving] = useState(false);
  const check = useAct();
  const pay = useAct();
  const paisa = rupeesToPaisa(rupees);
  const valid = paisa !== null && paisa >= LEAST;

  const submit = () => {
    if (method === 'bank') {
      router.push({ pathname: '/bank', params: { amount: rupees, ...(promo ? { code: promo.code } : {}) } });
      return;
    }
    pay.setError('');
    setApproving(true);
  };
  const start = (pin: string) =>
    pay.act(async () => {
      if (method === 'bank' || paisa === null) {
        return;
      }
      const { id, url } = await startTopUp({ gateway: method, amount: paisa, pin, ...(promo ? { code: promo.code } : {}) });
      keepPayment(id, url);
      setApproving(false);
      router.replace(`/payment/${id}`);
      await Linking.openURL(url).catch(() => undefined);
    });

  return (
    <Screen
      title={w('cust.topup.title')}
      error={error}
      offline={offline}
      footer={
        <>
          <Btn label={w('cust.topup.pay', { amount: paisa === null ? '' : formatRupees(paisa) }).trim()} disabled={!data || !valid || offline !== null} onPress={submit} />
          {method === 'bank' ? null : <Txt v="caption" center>{w('cust.topup.confirm')}</Txt>}
        </>
      }
    >
      <Input
        label={w('cust.topup.amount')}
        prefix="PKR"
        value={rupees}
        onChangeText={(text) => {
          setRupees(text);
          setPromo(null);
        }}
        keyboard="decimal-pad"
        error={rupees.length > 0 && !valid ? w('cust.topup.range') : undefined}
      />
      <Chips
        even
        options={AMOUNTS.map((value) => ({ value, label: Number(value).toLocaleString('en-US') }))}
        selected={AMOUNTS.filter((value) => value === rupees)}
        onToggle={(value) => {
          setRupees(value);
          setPromo(null);
        }}
      />
      <Section>{w('cust.topup.with')}</Section>
      <RadioCard selected={method === 'jazzcash'} onPress={() => setMethod('jazzcash')} title={w('cust.topup.jazzcash')} detail={w('cust.topup.mobile')} />
      <RadioCard selected={method === 'easypaisa'} onPress={() => setMethod('easypaisa')} title={w('cust.topup.easypaisa')} detail={w('cust.topup.mobile')} />
      <RadioCard selected={method === 'card'} onPress={() => setMethod('card')} title={w('cust.topup.card')} detail={w('cust.topup.cardLead')} />
      <RadioCard selected={method === 'bank'} onPress={() => setMethod('bank')} title={w('cust.topup.bank')} detail={w('cust.topup.bankLead')} />
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Input
            label={w('cust.topup.promo')}
            value={code}
            onChangeText={(text) => {
              setCode(text.toUpperCase());
              setPromo(null);
            }}
            maxLength={20}
          />
        </View>
        <Btn
          kind="secondary"
          label={w('cust.topup.apply')}
          disabled={check.busy || code.trim().length < 3 || !valid}
          onPress={() =>
            check.act(async () => {
              setPromo(await checkPromo(code.trim(), paisa ?? 0));
            })
          }
        />
      </Row>
      <Fault text={check.error} />
      {promo ? (
        <Banner icon={BadgePercent} tone="success" text={promo.kind === 'PERCENT' ? w('cust.topup.percent', { code: promo.code, amount: promo.amount }) : w('cust.topup.fixed', { code: promo.code, amount: formatRupees(promo.amount) })} />
      ) : null}
      <Approve open={approving} onClose={() => setApproving(false)} pinSet={data?.pinSet === true} busy={pay.busy} error={pay.error} onPin={start} />
    </Screen>
  );
}
