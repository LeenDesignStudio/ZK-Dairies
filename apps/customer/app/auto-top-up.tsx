import { Banner, Btn, Card, Chips, Grow, Input, RadioCard, Row, Toggle, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { loadWallet, rupeesToPaisa, saveAutoTopUp, type Gateway, type Wallet } from '../src/client';
import { Fault, Screen, Section, useAct, useBack, useLoad, useWords } from '../src/ui';

const AMOUNTS = ['200000', '300000', '500000'] as const;
const METHODS = [
  { value: 'jazzcash', label: 'cust.topup.jazzcash' },
  { value: 'easypaisa', label: 'cust.topup.easypaisa' },
  { value: 'card', label: 'cust.topup.card' },
] as const;

export default function AutoTopUpScreen() {
  const { w } = useWords();
  const { data, error, offline } = useLoad('auto', loadWallet);
  return data ? <Form wallet={data} offline={offline} /> : <Screen tab="wallet" title={w('cust.auto.title')} error={error} loading>{null}</Screen>;
}

function Form({ wallet, offline }: { wallet: Wallet; offline: string | null }) {
  const { w } = useWords();
  const back = useBack('/wallet');
  const [on, setOn] = useState(wallet.autoTopUp);
  const [below, setBelow] = useState(String((wallet.autoTopUpBelow ?? 100_000) / 100));
  const [amount, setAmount] = useState(String(wallet.autoTopUpAmount ?? AMOUNTS[1]));
  const [method, setMethod] = useState<Gateway>(METHODS.find((item) => item.value === wallet.autoTopUpMethod)?.value ?? 'jazzcash');
  const { busy, error, act } = useAct();
  const limit = rupeesToPaisa(below);
  const amounts = AMOUNTS.some((value) => value === amount) ? [...AMOUNTS] : [amount, ...AMOUNTS];
  return (
    <Screen
      tab="wallet"
      title={w('cust.auto.title')}
      offline={offline}
      footer={
        <Btn
          label={w('cust.common.save')}
          disabled={busy || offline !== null || (on && limit === null)}
          onPress={() =>
            act(async () => {
              await saveAutoTopUp(on && limit !== null ? { autoTopUp: true, autoTopUpAmount: Number(amount), autoTopUpBelow: limit, autoTopUpMethod: method } : { autoTopUp: false });
              back();
            })
          }
        />
      }
    >
      <Card>
        <Row>
          <Grow>
            <Txt v="strong">{w('cust.auto.title')}</Txt>
            <Txt v="small">{w('cust.auto.lead')}</Txt>
          </Grow>
          <Toggle label={w('cust.auto.title')} value={on} onChange={setOn} />
        </Row>
      </Card>
      {on ? (
        <>
          <Input label={w('cust.auto.below')} prefix="PKR" value={below} onChangeText={setBelow} keyboard="decimal-pad" />
          <Txt v="label">{w('cust.auto.by')}</Txt>
          <Chips even options={amounts.map((value) => ({ value, label: formatRupees(Number(value)) }))} selected={[amount]} onToggle={setAmount} />
          <Section>{w('cust.topup.with')}</Section>
          {METHODS.map((item) => (
            <RadioCard key={item.value} selected={method === item.value} onPress={() => setMethod(item.value)} title={w(item.label)} />
          ))}
          <Banner icon={Info} text={w('cust.auto.note')} />
        </>
      ) : null}
      <Fault text={error} />
    </Screen>
  );
}
