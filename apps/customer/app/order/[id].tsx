import { Badge, Banner, Btn, Card, Grow, IconTile, KeyValue, Row, Rule, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, CircleCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { cancelOrder, loadOrders, loadWallet } from '../../src/client';
import { shiftIso } from '../../src/days';
import { Fault, Screen, useAct, useLoad, useWords } from '../../src/ui';
import { cutoffText, dayText, statusText } from '../../src/words';
import { toneOf } from '../../src/tone';

async function loadAll() {
  const [orders, wallet] = await Promise.all([loadOrders(), loadWallet()]);
  return { orders, balance: wallet.balance };
}

/** The confirmation right after paying, and the same order later. */
export default function OrderScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; placed?: string }>();
  const [placed, setPlaced] = useState(params.placed === '1');
  const { data, error, offline, reload } = useLoad('order', loadAll);
  const { busy, error: failed, act } = useAct();
  const order = data?.orders.find((row) => row.id === params.id);
  if (!data || !order) {
    return <Screen title={w('cust.order.detail')} error={error || (data ? w('cust.error.generic') : '')} loading={!data}>{null}</Screen>;
  }
  const number = `#A-${order.number}`;
  const items = order.lines.map((line) => `${line.qty > 1 ? `${line.qty} × ` : ''}${line.product} ${line.unit}`).join(', ');
  const day = dayText(locale, order.date);

  if (placed) {
    return (
      <Screen
        plain
        title=""
        onBack={() => router.replace('/home')}
        footer={
          <>
            <Btn label={w('cust.outside.home')} onPress={() => router.replace('/home')} />
            <Btn kind="secondary" label={w('cust.order.view')} onPress={() => setPlaced(false)} />
          </>
        }
      >
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
          <IconTile icon={Check} tone="success" size={72} round solid />
          <Txt v="h1" center>{w('cust.order.addedTo', { date: day })}</Txt>
          <Txt v="lead" center>{w('cust.order.added', { items, date: day })}</Txt>
        </View>
        <Card>
          <KeyValue label={w('cust.order.number')} value={number} />
          <KeyValue label={w('cust.order.balance')} value={`${formatRupees(data.balance + order.total)} → ${formatRupees(data.balance)}`} />
          <KeyValue label={w('cust.order.cancelBefore')} value={`${cutoffText(locale, order.cutoff)}, ${dayText(locale, shiftIso(order.date, -1))}`} />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen tab="plans" title={w('cust.order.detail')} offline={offline}>
      <Card>
        <Row>
          <Grow>
            <Txt v="h3">{number}</Txt>
          </Grow>
          <Badge tone={toneOf(order.status)} label={statusText(locale, order.status)} />
        </Row>
        <KeyValue label={w('cust.order.date')} value={day} />
        <KeyValue label={w('cust.new.deliverTo')} value={order.address} />
        <Rule />
        {order.lines.map((line) => (
          <KeyValue key={line.productId} label={`${line.qty} × ${line.product} ${line.unit}`} value={formatRupees(line.amount)} />
        ))}
        {order.discount > 0 ? <KeyValue label={w('cust.order.referralDiscount')} value={`− ${formatRupees(order.discount)}`} /> : null}
        <Rule />
        <KeyValue label={w('cust.order.total')} value={formatRupees(order.total)} />
      </Card>
      {order.status === 'CANCELLED' ? <Banner icon={CircleCheck} text={w('cust.order.cancelled')} /> : null}
      <Fault text={failed} />
      {order.canCancel ? (
        <Btn
          kind="dangerOutline"
          label={w('cust.order.cancel')}
          disabled={busy || offline !== null}
          onPress={() =>
            act(async () => {
              await cancelOrder(order.id);
              reload();
            })
          }
        />
      ) : null}
    </Screen>
  );
}
