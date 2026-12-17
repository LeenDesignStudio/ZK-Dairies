import { t } from '@zk/i18n';
import { Avatar, Badge, Btn, Card, Empty, Grow, KeyValue, Row, Txt, brand, danger, success } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Clock, MapPin, Route as RouteIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { currentRoute, nextStop, type Day, type Route } from '../src/day';
import { Page, Progress, Stat, SyncPill, Waiting } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { clock, dayLabel, greeting, money, say, slotName } from '../src/text';

export default function ShiftScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { day } = useRun();
  const now = new Date();
  const open = day?.home.shiftOpen === true;
  const eyebrow = open ? dayLabel(locale, now) : `${dayLabel(locale, now)} · ${clock(locale, now)}`;
  return (
    <Page
      tab="shift"
      eyebrow={eyebrow}
      title={!day ? t(locale, 'run.tab.shift') : open ? t(locale, 'run.today') : greeting(locale, now, day.home.name)}
      right={
        <Row gap={8}>
          <SyncPill />
          {day && open ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t(locale, 'run.profile.title')} onPress={() => router.push('/profile' as Href)}>
              <Avatar name={day.home.name} size={40} />
            </Pressable>
          ) : null}
        </Row>
      }
      footer={day && !open ? <Btn kind="success" icon={Clock} label={t(locale, 'run.start')} onPress={() => router.push('/location' as Href)} /> : undefined}
    >
      {!day ? <Waiting /> : open ? <OnShift day={day} /> : <OffShift day={day} />}
    </Page>
  );
}

function runLine(locale: 'en' | 'ur', route: Route | null, zones: readonly string[]): string {
  const area = route && route.zones.length > 0 ? route.zones : zones;
  return [area.join(', '), route ? say(locale, 'run.run', { slot: slotName(locale, route.slot) }) : ''].filter((text) => text.length > 0).join(' · ');
}

function OffShift({ day }: { day: Day }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { refresh } = useRun();
  const route = currentRoute(day.routes);
  const first = route ? nextStop(route) : null;
  return (
    <>
      <Card label={t(locale, 'run.profile.title')} onPress={() => router.push('/profile' as Href)}>
        <Row>
          <Avatar name={day.home.name} size={48} />
          <Grow>
            <Txt v="h3">{day.home.name}</Txt>
            <Txt v="small">{runLine(locale, route, day.home.zones)}</Txt>
          </Grow>
          <Badge tone="neutral" label={t(locale, 'run.off')} />
        </Row>
      </Card>
      {route ? (
        <Card style={{ gap: 12 }}>
          <Txt v="eyebrow">{t(locale, 'run.today')}</Txt>
          <Row gap={8}>
            <Figure value={String(route.stops.length)} label={t(locale, 'run.stops')} />
            <Figure value={String(route.load.reduce((sum, line) => sum + line.qty, 0))} label={t(locale, 'run.pouches')} />
            <Figure value={route.km === null ? t(locale, 'run.none') : String(route.km)} label={t(locale, 'run.km')} />
          </Row>
          {first ? <KeyValue label={t(locale, 'run.firstStop')} value={first.name} /> : null}
          <KeyValue label={t(locale, 'run.cashToCollect')} value={money(locale, route.stops.reduce((sum, stop) => sum + stop.cashDue, 0))} />
        </Card>
      ) : (
        <Card>
          <Empty icon={RouteIcon} title={t(locale, 'run.noRoute')} detail={t(locale, 'run.noRouteLead')} />
          <Btn kind="secondary" label={t(locale, 'run.refresh')} onPress={() => void refresh()} />
        </Card>
      )}
      <Card>
        <Row style={{ alignItems: 'flex-start' }} gap={10}>
          <MapPin size={20} color={brand} strokeWidth={2} />
          <Grow>
            <Txt v="strong">{t(locale, 'run.locationCard')}</Txt>
            <Txt v="small">{t(locale, 'run.locationCardLead')}</Txt>
          </Grow>
        </Row>
      </Card>
    </>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Txt v="h1">{value}</Txt>
      <Txt v="caption">{label}</Txt>
    </View>
  );
}

function OnShift({ day }: { day: Day }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { home } = day;
  const stops = day.routes.flatMap((route) => route.stops);
  const done = home.delivered + home.failed;
  const share = stops.length === 0 ? 0 : Math.min(1, done / stops.length);
  const dash = t(locale, 'run.none');
  return (
    <>
      <Card>
        <Row>
          <Grow>
            <Txt v="strong">{say(locale, 'run.openSince', { time: home.startedAt ? clock(locale, home.startedAt) : dash })}</Txt>
            <Txt v="caption">{runLine(locale, currentRoute(day.routes), home.zones)}</Txt>
          </Grow>
          <Badge tone="success" label={t(locale, 'run.on')} />
        </Row>
      </Card>
      <Row gap={10}>
        <Stat label={t(locale, 'run.deliveries')} value={`${home.delivered} / ${stops.length}`} />
        <Stat label={t(locale, 'run.missed')} value={String(home.missed)} tone={home.missed > 0 ? danger : undefined} />
      </Row>
      <Row gap={10}>
        <Stat label={t(locale, 'run.onTime')} value={home.onTimeRate === null ? dash : `${home.onTimeRate}%`} tone={home.onTimeRate === null ? undefined : success} />
        <Stat label={t(locale, 'run.rating')} value={home.rating === null ? dash : home.rating.toFixed(1)} />
      </Row>
      <Row gap={10}>
        <Stat label={t(locale, 'run.collected')} value={money(locale, home.collected)} />
        <Stat label={t(locale, 'run.handed')} value={money(locale, home.handed)} />
      </Row>
      <View style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="small">{t(locale, 'run.progress')}</Txt>
          <Txt v="label">{`${Math.round(share * 100)}%`}</Txt>
        </Row>
        <Progress share={share} label={t(locale, 'run.progress')} />
      </View>
      <Row gap={10}>
        <Btn grow small kind="secondary" label={t(locale, 'run.reportIssue')} onPress={() => router.push('/report' as Href)} />
        <Btn grow small kind="dark" label={t(locale, 'run.end')} onPress={() => router.push('/end' as Href)} />
      </Row>
    </>
  );
}
