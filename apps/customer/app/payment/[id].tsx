import { Banner, Btn, Card, IconTile, KeyValue, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Info, Smartphone, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { loadTopUp } from '../../src/client';
import { openFile } from '../../src/files';
import { useGateway } from '../../src/movement';
import { paymentUrl } from '../../src/payment';
import { Fault, Screen, useAct, useLoad, useWords } from '../../src/ui';
import { stamp } from '../../src/words';

const CHECK_MS = 5000;
const WAIT_SECONDS = 180;

/** Waits for the gateway, then shows the result. Leaving never cancels: the customer may already have paid. */
export default function PaymentScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const gateway = useGateway();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const { data, error, reload } = useLoad(`payment-${id}`, () => loadTopUp(id), CHECK_MS);
  const { busy, error: failed, act } = useAct();
  const [left, setLeft] = useState(WAIT_SECONDS);
  const [asked, setAsked] = useState(false);
  const waiting = data?.status === 'PENDING';

  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const leave = () => router.replace('/wallet');
  if (!data) {
    return <Screen title={w('cust.topup.title')} error={error} loading onBack={leave}>{null}</Screen>;
  }
  const amount = formatRupees(data.amount);
  const method = gateway(data.gateway);

  if (data.status === 'CONFIRMED') {
    return (
      <Screen
        plain
        title=""
        onBack={leave}
        footer={
          <>
            <Btn label={w('cust.common.done')} onPress={leave} />
            <Btn kind="secondary" label={w('cust.receipt.download')} disabled={busy} onPress={() => act(() => openFile('receipt', id))} />
          </>
        }
      >
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
          <IconTile icon={Check} tone="success" size={72} round solid />
          <Txt v="h1" center>{w('cust.receipt.added', { amount })}</Txt>
          {data.balanceAfter === null ? null : <Txt v="lead" center>{w('cust.receipt.newBalance', { method, amount: formatRupees(data.balanceAfter) })}</Txt>}
        </View>
        <Card>
          <KeyValue label={w('cust.receipt.reference')} value={data.reference} />
          <KeyValue label={w('cust.receipt.date')} value={stamp(locale, data.at)} />
          {data.balanceAfter === null ? null : <KeyValue label={w('cust.receipt.after')} value={formatRupees(data.balanceAfter)} />}
        </Card>
        <Fault text={failed} />
      </Screen>
    );
  }

  const url = paymentUrl(id);
  if (!waiting) {
    return (
      <Screen plain title={w('cust.topup.title')} onBack={leave} footer={<Btn label={w('cust.common.retry')} onPress={() => router.replace('/top-up')} />}>
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
          <IconTile icon={X} tone="danger" size={72} round solid />
          <Txt v="lead" center>{w('cust.wait.failed')}</Txt>
        </View>
      </Screen>
    );
  }
  return (
    <Screen
      title={w('cust.topup.title')}
      onBack={leave}
      error={error}
      footer={
        <>
          <Btn
            label={w('cust.wait.approved')}
            onPress={() => {
              setAsked(true);
              reload();
            }}
          />
          <Btn kind="secondary" label={w('cust.wait.leave')} onPress={leave} />
        </>
      }
    >
      <Card>
        <KeyValue label={w('cust.topup.amount')} value={amount} />
        <KeyValue label={w('cust.wait.method')} value={method} />
      </Card>
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
        <IconTile icon={Smartphone} tone="brand" size={72} round />
        <Txt v="h2" center>{w('cust.wait.title')}</Txt>
        <Txt v="lead" center>{w('cust.wait.lead', { method, amount })}</Txt>
        <Txt v="strong" center>
          {left > 0 && !asked ? w('cust.wait.waiting', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : w('cust.wait.still')}
        </Txt>
        {url ? <Btn small kind="link" label={w('cust.wait.again')} onPress={() => void Linking.openURL(url)} /> : null}
      </View>
      <Banner icon={Info} text={w('cust.wait.note')} />
    </Screen>
  );
}
