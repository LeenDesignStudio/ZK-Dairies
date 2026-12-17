import { Badge, Btn, Card, Empty, Grow, Row, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { ShoppingBag } from 'lucide-react-native';
import { loadOrders } from '../src/client';
import { toneOf } from '../src/tone';
import { Screen, useGo, useLoad, useWords } from '../src/ui';
import { dayText, statusText } from '../src/words';

export default function OrdersScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline } = useLoad('orders', loadOrders);
  return (
    <Screen tab="plans" title={w('cust.order.mine')} error={error} loading={!data} offline={offline}>
      {data?.length === 0 ? (
        <>
          <Empty icon={ShoppingBag} title={w('cust.order.none')} />
          <Btn label={w('cust.shop.title')} onPress={() => go('/shop')} />
        </>
      ) : null}
      {data?.map((order) => (
        <Card key={order.id} label={`#A-${order.number}`} onPress={() => go(`/order/${order.id}`)}>
          <Row>
            <Grow>
              <Txt v="strong">{`#A-${order.number} · ${dayText(locale, order.date)}`}</Txt>
              <Txt v="small" lines={1}>{order.lines.map((line) => `${line.qty} × ${line.product} ${line.unit}`).join(', ')}</Txt>
            </Grow>
            <Amount total={formatRupees(order.total)} label={statusText(locale, order.status)} tone={toneOf(order.status)} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}

function Amount({ total, label, tone }: { total: string; label: string; tone: ReturnType<typeof toneOf> }) {
  return (
    <Row gap={8}>
      <Txt v="strong">{total}</Txt>
      <Badge tone={tone} label={label} />
    </Row>
  );
}
