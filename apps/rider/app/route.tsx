import { t } from '@zk/i18n';
import { Badge, Btn, color, Icon, Label, Notice, Row, Shell, Spacer, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { Linking, Pressable, View } from 'react-native';
import { useLocale } from '../src/locale';
import { fill, OPEN, qtyText, RiderTabs, rupees, slotText, useRun, type Stop } from '../src/rider';

function StopRow({ stop, last, onPress }: { stop: Stop; last: boolean; onPress: () => void }) {
  const finished = !OPEN.includes(stop.status);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.subtle,
        opacity: finished ? 0.6 : 1,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T f="bold" size={14}>{`${stop.position} · ${stop.name}`}</T>
        <T size={12} tint="muted" lines={1}>
          {stop.address}
        </T>
      </View>
      <T f="semibold" size={14}>
        {qtyText(stop.qty, stop.unit)}
      </T>
      {stop.status === 'DELIVERED' ? <Icon name="check" size={16} tint="success" /> : null}
      {stop.status === 'FAILED' ? <Icon name="x" size={16} tint="danger" /> : null}
    </Pressable>
  );
}

// Rider 04 · Route
export default function RouteScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data, error } = useRun();
  const routes = data?.routes ?? [];
  const stops = routes.flatMap((route) => route.stops);
  const done = stops.filter((stop) => !OPEN.includes(stop.status)).length;
  const open = stops.filter((stop) => OPEN.includes(stop.status));
  const next = open[0];
  const nextRoute = next
    ? routes.find((route) => route.stops.some((stop) => stop.id === next.id))
    : undefined;
  const coming = open.slice(1);
  const finished = stops.filter((stop) => !OPEN.includes(stop.status));
  const cash = data ? Math.max(0, data.home.collected - data.home.handed) : 0;
  const percent = stops.length > 0 ? done / stops.length : 0;

  const header = (
    <View
      style={{ backgroundColor: color.ink, paddingHorizontal: 20, paddingVertical: 18, gap: 10 }}
    >
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={12} tint="border">
            {routes.length > 0
              ? [...new Set(routes.map((route) => slotText(locale, route.slot)))].join(' · ')
              : ' '}
          </T>
          <T f="heading" size={22} tint="white">
            {t(locale, 'rd.route.title')}
          </T>
        </View>
        {data && data.pending > 0 ? (
          <Row
            gap={6}
            style={{
              backgroundColor: color.amber,
              borderRadius: 99,
              paddingHorizontal: 8,
              paddingVertical: 4,
            }}
          >
            <Icon name="wifioff" size={14} />
            <T f="bold" size={12}>
              {fill(locale, 'rd.route.offline', { n: data.pending })}
            </T>
          </Row>
        ) : null}
      </Row>
      <Row>
        <T size={13} tint="white">
          {fill(locale, 'rd.route.progress', { done, total: stops.length })}
        </T>
        <Spacer />
        <T size={13} tint="border">
          {fill(locale, 'rd.route.cash', { amount: rupees(cash, locale) })}
        </T>
      </Row>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: '#0A3320', overflow: 'hidden' }}>
        <View
          style={{
            height: 8,
            borderRadius: 4,
            backgroundColor: '#4FAE73',
            width: `${Math.round(percent * 100)}%`,
          }}
        />
      </View>
    </View>
  );

  return (
    <Shell
      locale={locale}
      gap={12}
      padX={16}
      bar={header}
      footer={<RiderTabs locale={locale} active="route" />}
    >
      <View style={{ height: 4 }} />
      {data && stops.length === 0 ? (
        <T size={14} tint="muted">
          {t(locale, 'rider.noRoute')}
        </T>
      ) : null}
      {nextRoute && !nextRoute.loaded ? (
        <Notice tone="warning">
          <Row>
            <View style={{ flex: 1 }}>
              <T size={13}>{t(locale, 'rd.route.loadFirst')}</T>
            </View>
            <Btn
              label={t(locale, 'rd.goLoad')}
              kind="secondary"
              height={36}
              full={false}
              onPress={() => router.replace('/load')}
            />
          </Row>
        </Notice>
      ) : null}
      {next ? (
        <View
          style={{
            backgroundColor: color.white,
            borderWidth: 2,
            borderColor: color.brand,
            borderRadius: 16,
            padding: 16,
            gap: 10,
          }}
        >
          <Row>
            <T f="bold" size={12} tint="brand">
              {fill(locale, 'rd.route.next', { n: next.position })}
            </T>
            <Spacer />
            <T size={12} tint="muted">
              {slotText(locale, nextRoute?.slot ?? '')}
            </T>
          </Row>
          <T f="bold" size={20}>
            {next.name}
          </T>
          <T size={14} tint="label">
            {next.address}
          </T>
          <Row gap={6}>
            <Badge label={qtyText(next.qty, next.unit, next.product)} />
          </Row>
          {next.instructions.length > 0 ? (
            <View
              style={{
                backgroundColor: color.warningSoft,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <T size={13} style={{ color: '#78350F' }}>
                {next.instructions}
              </T>
            </View>
          ) : null}
          <Row gap={8}>
            <Btn
              label={t(locale, 'rd.route.navigate')}
              icon="route"
              kind="secondary"
              full={false}
              style={{ flex: 1 }}
              onPress={() =>
                void Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${next.lat},${next.lng}`,
                )
              }
            />
            <Btn
              label={t(locale, 'rd.route.door')}
              full={false}
              style={{ flex: 1 }}
              onPress={() => router.push(`/stop/${next.id}`)}
            />
          </Row>
        </View>
      ) : null}
      {data && stops.length > 0 && !next ? (
        <Notice>
          <T size={13} tint="dark">
            {t(locale, 'rd.route.allDone')}
          </T>
        </Notice>
      ) : null}
      {coming.length > 0 ? (
        <>
          <Label>{t(locale, 'rd.route.coming')}</Label>
          <View
            style={{
              backgroundColor: color.white,
              borderWidth: 1,
              borderColor: color.line,
              borderRadius: 14,
              overflow: 'hidden',
            }}
          >
            {coming.map((stop, index) => (
              <StopRow
                key={stop.id}
                stop={stop}
                last={index === coming.length - 1}
                onPress={() => router.push(`/stop/${stop.id}`)}
              />
            ))}
          </View>
        </>
      ) : null}
      {finished.length > 0 ? (
        <>
          <Label>{t(locale, 'rd.route.finished')}</Label>
          <View
            style={{
              backgroundColor: color.white,
              borderWidth: 1,
              borderColor: color.line,
              borderRadius: 14,
              overflow: 'hidden',
            }}
          >
            {finished.map((stop, index) => (
              <StopRow
                key={stop.id}
                stop={stop}
                last={index === finished.length - 1}
                onPress={() => router.push(`/stop/${stop.id}`)}
              />
            ))}
          </View>
        </>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
