import { t } from '@zk/i18n';
import { Badge, Banner, Btn, Card, Empty, Grow, Row, Segmented, Txt, fill, line } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Check, Clock, Package, Route as RouteIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { currentRoute, isDone, nextStop, type Route, type Stop } from '../src/day';
import { Page, Progress, SyncPill, Waiting } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { amountOf, money, reasonName, say, slotName } from '../src/text';

export default function RouteScreen() {
  const { locale } = useLocale();
  const { day } = useRun();
  const [chosen, setChosen] = useState<string | null>(null);
  const routes = day?.routes ?? [];
  const route = routes.find((row) => row.id === chosen) ?? currentRoute(routes);
  return (
    <Page
      tab="route"
      eyebrow={route ? [slotName(locale, route.slot), route.zones.join(', ')].filter((text) => text.length > 0).join(' · ') : undefined}
      title={t(locale, 'run.route.title')}
      right={<SyncPill />}
    >
      {!day ? <Waiting /> : null}
      {day && !route ? <Empty icon={RouteIcon} title={t(locale, 'run.noRoute')} detail={t(locale, 'run.noRouteLead')} /> : null}
      {routes.length > 1 && route ? (
        <Segmented options={routes.map((row) => ({ value: row.id, label: slotName(locale, row.slot) }))} value={route.id} onChange={setChosen} />
      ) : null}
      {day && route ? <RouteBody route={route} shiftOpen={day.home.shiftOpen} collected={day.home.collected} /> : null}
    </Page>
  );
}

function RouteBody({ route, shiftOpen, collected }: { route: Route; shiftOpen: boolean; collected: number }) {
  const router = useRouter();
  const { locale } = useLocale();
  const finished = route.stops.filter(isDone);
  const next = nextStop(route);
  const coming = route.stops.filter((stop) => !isDone(stop) && stop.id !== next?.id);
  return (
    <>
      <View style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="small">{say(locale, 'run.done', { done: finished.length, total: route.stops.length })}</Txt>
          <Txt v="label" style={{ fontSize: 13 }}>{say(locale, 'run.cashAmount', { amount: money(locale, collected) })}</Txt>
        </Row>
        <Progress share={route.stops.length === 0 ? 0 : finished.length / route.stops.length} label={t(locale, 'run.progress')} />
      </View>
      {!shiftOpen && next ? (
        <Card>
          <Banner tone="warning" icon={Clock} text={t(locale, 'run.startFirst')} />
          <Btn small kind="soft" label={t(locale, 'run.start')} onPress={() => router.navigate('/shift' as Href)} />
        </Card>
      ) : null}
      {shiftOpen && !route.loaded ? (
        <Card>
          <Banner tone="warning" icon={Package} text={t(locale, 'run.loadFirst')} />
          <Btn small kind="soft" label={t(locale, 'run.load.title')} onPress={() => router.navigate('/load' as Href)} />
        </Card>
      ) : null}
      {next ? (
        <NextCard stop={next} />
      ) : (
        <Card>
          <Empty icon={Check} title={t(locale, 'run.allDone')} detail={t(locale, 'run.allDoneLead')} />
          <Btn kind="dark" label={t(locale, 'run.end')} onPress={() => router.push('/end' as Href)} />
        </Card>
      )}
      {coming.length > 0 ? <StopList title={t(locale, 'run.coming')} stops={coming} /> : null}
      {finished.length > 0 ? <StopList title={t(locale, 'run.finished')} stops={finished} /> : null}
    </>
  );
}

function NextCard({ stop }: { stop: Stop }) {
  const router = useRouter();
  const { locale } = useLocale();
  return (
    <Card style={{ padding: 18, gap: 10 }}>
      <Txt v="eyebrow">{say(locale, 'run.next', { number: stop.index })}</Txt>
      <Txt v="h3">{stop.name}</Txt>
      <Txt>{stop.address}</Txt>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <Badge label={amountOf(stop.qty, stop.unit)} />
        {stop.extras.map((extra) => (
          <Badge key={`${extra.name}${extra.unit}`} tone="warning" label={`+ ${amountOf(extra.qty, `${extra.name} ${extra.unit}`)}`} />
        ))}
        <Badge tone="neutral" label={payLabel(locale, stop)} />
      </Row>
      {stop.instructions.length > 0 ? (
        <View style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: fill }}>
          <Txt v="small">{stop.instructions}</Txt>
        </View>
      ) : null}
      <Row gap={8}>
        <Btn grow kind="secondary" label={t(locale, 'run.navigate')} onPress={() => router.push(`/stop/${stop.id}/map` as Href)} />
        <Btn grow label={t(locale, 'run.atDoor')} onPress={() => router.push(`/stop/${stop.id}` as Href)} />
      </Row>
    </Card>
  );
}

function payLabel(locale: 'en' | 'ur', stop: Stop): string {
  if (stop.wallet !== null) {
    return t(locale, 'run.walletNoCash');
  }
  return stop.cashDue > 0 ? say(locale, 'run.cashDue', { amount: money(locale, stop.cashDue) }) : t(locale, 'run.noCash');
}

function StopList({ title, stops }: { title: string; stops: readonly Stop[] }) {
  return (
    <View style={{ gap: 12 }}>
      <Txt v="eyebrow">{title}</Txt>
      <Card style={{ padding: 0, gap: 0 }}>
        {stops.map((stop, index) => (
          <StopRow key={stop.id} stop={stop} first={index === 0} />
        ))}
      </Card>
    </View>
  );
}

function StopRow({ stop, first }: { stop: Stop; first: boolean }) {
  const router = useRouter();
  const { locale } = useLocale();
  const title = `${stop.index} · ${stop.name}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => router.push(`/stop/${stop.id}` as Href)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 59, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderColor: line }}
    >
      <Grow>
        <Txt v="strong" style={{ fontSize: 14 }}>{title}</Txt>
        <Txt v="caption">{stop.address}</Txt>
      </Grow>
      <Txt v="small">{amountOf(stop.qty, stop.unit)}</Txt>
      <RowBadge stop={stop} />
    </Pressable>
  );

  function RowBadge({ stop: row }: { stop: Stop }) {
    if (row.status === 'DELIVERED') {
      return <Badge tone="success" label={t(locale, 'run.delivered')} />;
    }
    if (isDone(row)) {
      return <Badge tone="danger" label={row.status === 'FAILED' ? reasonName(locale, row.reason) : t(locale, 'run.failed')} />;
    }
    if (row.extras.length > 0) {
      return <Badge tone="warning" label={`+ ${row.extras.map((extra) => extra.name).join(', ')}`} />;
    }
    return row.cashDue > 0 ? <Badge label={t(locale, 'run.cash')} /> : null;
  }
}
