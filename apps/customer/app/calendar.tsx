import { Badge, Btn, Card, Grow, Row, Txt, brand, danger, muted, success, warning } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { loadHome, loadOrders, loadStops } from '../src/client';
import { todayIso } from '../src/days';
import { MonthGrid, weeksOf } from '../src/month';
import { Screen, useGo, useLoad, useWords } from '../src/ui';
import { toneOf } from '../src/tone';
import { dayText, statusText } from '../src/words';
import { dayStatus } from './plans';

const DOTS: Record<string, string> = { DELIVERED: success, SKIPPED: warning, MISSED: danger, FAILED: danger, OUT: brand };

export default function CalendarScreen() {
  const { w } = useWords();
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  return (
    <Screen tab="plans" title={w('cust.cal.title')}>
      <MonthView key={month} month={month} onMonth={setMonth} />
    </Screen>
  );
}

function MonthView({ month, onMonth }: { month: string; onMonth: (month: string) => void }) {
  const { locale, w } = useWords();
  const go = useGo();
  const today = todayIso();
  const [day, setDay] = useState(month === today.slice(0, 7) ? today : `${month}-01`);
  const weeks = weeksOf(month);
  const first = weeks[0]?.[0] ?? `${month}-01`;
  const last = weeks.at(-1)?.[6] ?? `${month}-28`;
  const { data, error } = useLoad(`calendar-${month}`, async () => {
    const [stops, orders, home] = await Promise.all([loadStops(first, last), loadOrders(), loadHome()]);
    return { stops, orders: orders.filter((order) => order.status !== 'CANCELLED'), from: home.cutoff.from };
  });
  const stops = data?.stops.filter((stop) => stop.date === day) ?? [];
  const orders = data?.orders.filter((order) => order.date === day) ?? [];
  const status = dayStatus(stops, day);
  const legend = [
    { label: w('cust.cal.delivered'), color: success },
    { label: w('cust.cal.skipped'), color: warning },
    { label: w('cust.cal.missed'), color: danger },
    { label: w('cust.cal.today'), color: brand },
  ];
  return (
    <>
      <Card>
        <MonthGrid month={month} onMonth={onMonth} selected={day} onSelect={setDay} dot={(iso) => DOTS[dayStatus(data?.stops ?? [], iso) ?? ''] ?? null} />
        <Row style={{ justifyContent: 'space-between' }}>
          {legend.map((item) => (
            <Row key={item.label} gap={5}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.color }} />
              <Txt v="caption">{item.label}</Txt>
            </Row>
          ))}
        </Row>
      </Card>
      {error ? <Txt v="small" color={danger}>{error}</Txt> : null}
      <Card>
        <Row>
          <Grow>
            <Txt v="strong">{day === today ? `${dayText(locale, day)} · ${w('cust.home.today')}` : dayText(locale, day)}</Txt>
          </Grow>
          {status ? <Badge tone={toneOf(status)} label={statusText(locale, status)} /> : null}
        </Row>
        {stops.map((stop) => (
          <Line key={stop.id} label={`${stop.product} ${stop.unit}`} value={`${stop.qty} × ${formatRupees(stop.price)}`} />
        ))}
        {orders.flatMap((order) =>
          order.lines.map((line) => <Line key={`${order.id}-${line.productId}`} label={`${line.product} ${line.unit} (${w('cust.cal.addon')})`} value={`${line.qty} × ${formatRupees(Math.round(line.amount / line.qty))}`} />),
        )}
        {data && stops.length === 0 && orders.length === 0 ? <Txt color={muted}>{w('cust.cal.none')}</Txt> : null}
        <Row>
          {day <= today && stops[0] ? <Btn small grow kind="secondary" label={w('cust.cal.problem')} onPress={() => go(`/support/new?delivery=${stops[0]?.id ?? ''}&day=${day}`)} /> : null}
          {data && day >= data.from ? <Btn small grow kind="secondary" label={w('cust.cal.addItem')} onPress={() => go(`/order/new?date=${day}`)} /> : null}
        </Row>
      </Card>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Row>
      <Grow>
        <Txt>{label}</Txt>
      </Grow>
      <Txt v="label">{value}</Txt>
    </Row>
  );
}
