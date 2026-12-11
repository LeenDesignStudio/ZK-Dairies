import { t, type Locale } from '@zk/i18n';
import {
  AppBar,
  Badge,
  Btn,
  Card,
  color,
  Icon,
  IconBtn,
  LinkText,
  Row,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { LIVE_REFRESH_MS, tileOf } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, TextInput, View } from 'react-native';
import { apiBase } from '../../src/api';
import { authed, loadStop, rateStop, type StopDetail } from '../../src/client';
import { fault, useToken } from '../../src/gate';
import { statusLabel } from '../../src/labels';
import { useLocale } from '../../src/locale';
import { dayLabel } from '../../src/pieces';
import { CustomerTabs, fill, qtyText, slotLabel, toneFor } from '../../src/ui';

const MAP_HEIGHT = 400;
const TILE = 256;
const NEAR_SECONDS = 10 * 60;
const TAGS = [
  'cx.done.tagOnTime',
  'cx.done.tagFresh',
  'cx.done.tagPolite',
  'cx.done.tagLate',
  'cx.done.tagLeaked',
] as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function clock(locale: Locale, at: Date): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  })
    .format(at)
    .toLowerCase();
}

/** Which of Loaded, On the way, Near you, Delivered the stop has reached (0 = none yet). */
function stepOf(stop: StopDetail): number {
  if (stop.status === 'DELIVERED') {
    return 4;
  }
  if (stop.status !== 'OUT') {
    return 0;
  }
  const eta = stop.rider?.etaSeconds ?? null;
  return eta !== null && eta <= NEAR_SECONDS ? 3 : 2;
}

type Tile = { col: number; row: number; url: string };

function useTiles(
  token: string | null,
  lat: number,
  lng: number,
): { tiles: Tile[]; origin: { col: number; row: number }; at: { x: number; y: number } | null } {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const valid = Number.isFinite(lat) && Number.isFinite(lng);
  const point = valid ? tileOf(lat, lng, 15) : null;
  const x0 = point ? Math.floor(point.x) : 0;
  const y0 = point ? Math.floor(point.y) : 0;
  useEffect(() => {
    if (!token || !valid) {
      return;
    }
    let active = true;
    void (async () => {
      const next: Tile[] = [];
      for (const row of [y0 - 1, y0, y0 + 1]) {
        for (const col of [x0 - 1, x0, x0 + 1]) {
          const response = await fetch(`${apiBase()}/me/map-tiles/15/${col}/${row}`, {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null);
          if (!response || !response.ok) {
            continue;
          }
          const bytes = new Uint8Array(await response.arrayBuffer());
          let binary = '';
          for (const byte of bytes) {
            binary += String.fromCharCode(byte);
          }
          next.push({ col, row, url: `data:image/png;base64,${btoa(binary)}` });
        }
      }
      if (active) {
        setTiles(next);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, valid, x0, y0]);
  return {
    tiles,
    origin: { col: x0 - 1, row: y0 - 1 },
    at: point ? { x: (point.x - (x0 - 1)) * TILE, y: (point.y - (y0 - 1)) * TILE } : null,
  };
}

function LiveMap({
  token,
  stop,
  onBack,
  backLabel,
}: {
  token: string | null;
  stop: StopDetail;
  onBack: () => void;
  backLabel: string;
}) {
  const [width, setWidth] = useState(390);
  const rider = stop.rider;
  const { tiles, origin, at } = useTiles(token, Number(rider?.lat), Number(rider?.lng));
  const left = at ? width / 2 - at.x : 0;
  const top = at ? MAP_HEIGHT / 2 - at.y : 0;
  return (
    <View
      style={{ height: MAP_HEIGHT, backgroundColor: '#E6EEEA', overflow: 'hidden' }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {/* Street pattern shown until (or instead of) map tiles. */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 130,
          height: 16,
          backgroundColor: color.white,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 280,
          height: 14,
          backgroundColor: color.white,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: '23%',
          width: 16,
          backgroundColor: color.white,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: '67%',
          width: 22,
          backgroundColor: color.white,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: '33%',
          top: 170,
          width: 110,
          height: 80,
          borderRadius: 8,
          backgroundColor: '#D5E8D4',
        }}
      />
      {tiles.map((tile) => (
        <Image
          key={`${tile.col}-${tile.row}`}
          source={{ uri: tile.url }}
          accessibilityIgnoresInvertColors
          style={{
            position: 'absolute',
            width: TILE,
            height: TILE,
            left: left + (tile.col - origin.col) * TILE,
            top: top + (tile.row - origin.row) * TILE,
          }}
        />
      ))}
      {rider ? (
        <View
          style={{
            position: 'absolute',
            left: at ? width / 2 - 18 : 80,
            top: at ? MAP_HEIGHT / 2 - 18 : 300,
            width: 36,
            height: 36,
            borderRadius: 18,
            borderWidth: 3,
            borderColor: color.white,
            backgroundColor: color.brand,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T f="bold" size={11} tint="white">
            {initials(rider.name)}
          </T>
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: 16, top: 16 }}>
        <IconBtn icon="back" label={backLabel} onPress={onBack} />
      </View>
    </View>
  );
}

function Tracking({
  locale,
  token,
  stop,
}: {
  locale: Locale;
  token: string | null;
  stop: StopDetail;
}) {
  const router = useRouter();
  const step = stepOf(stop);
  const eta = stop.rider?.etaSeconds ?? null;
  const steps = [
    t(locale, 'cx.track.stepLoaded'),
    t(locale, 'cx.track.stepWay'),
    t(locale, 'cx.track.stepNear'),
    t(locale, 'cx.track.stepDone'),
  ];
  const live = stop.status === 'OUT' && eta !== null && eta > 0;
  return (
    <>
      <LiveMap
        token={token}
        stop={stop}
        onBack={() => router.back()}
        backLabel={t(locale, 'app.back')}
      />
      <View
        style={{
          backgroundColor: color.white,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          marginTop: -22,
          padding: 20,
          gap: 14,
        }}
      >
        <Row align="flex-end">
          <View style={{ flex: 1, gap: 2 }}>
            <T size={13} tint="muted">
              {live ? t(locale, 'cx.track.arriving') : dayLabel(locale, stop.date)}
            </T>
            <T f="display" size={30}>
              {live
                ? clock(locale, new Date(Date.now() + eta * 1000))
                : slotLabel(locale, stop.slot)}
            </T>
          </View>
          {live ? (
            <Badge
              label={fill(locale, 'cx.track.minutes', { n: Math.max(1, Math.round(eta / 60)) })}
            />
          ) : (
            <Badge label={statusLabel(locale, stop.status)} tone={toneFor(stop.status)} />
          )}
        </Row>
        <Row gap={6}>
          {steps.map((label, index) => (
            <View
              key={label}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                backgroundColor:
                  index < step - 1 ? color.brand : index === step - 1 ? '#7FC59A' : color.line,
              }}
            />
          ))}
        </Row>
        <Row gap={8}>
          {steps.map((label, index) => (
            <View key={label} style={{ flex: 1 }}>
              <T
                size={11}
                f={index === step - 1 ? 'bold' : 'regular'}
                tint={index === step - 1 ? 'dark' : 'muted'}
              >
                {label}
              </T>
            </View>
          ))}
        </Row>
        {stop.rider ? (
          <Row gap={10} style={{ backgroundColor: color.dim, borderRadius: 14, padding: 12 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: color.brand,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T f="bold" size={14} tint="white">
                {initials(stop.rider.name)}
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T f="bold" size={15}>
                {stop.rider.name}
              </T>
              <T size={12} tint="muted">
                {fill(locale, 'cx.track.rider', { qty: qtyText(stop.qty, '', stop.product) })}
              </T>
            </View>
            <IconBtn
              icon="chat"
              label={t(locale, 'cx.acct.help')}
              onPress={() => router.push('/support')}
            />
          </Row>
        ) : (
          <Card tone="dim">
            <T size={13} tint="muted">
              {t(locale, 'cx.track.noRider')}
            </T>
          </Card>
        )}
        <T size={12} tint="muted" lh={1.4}>
          {stop.rider ? t(locale, 'cx.track.masked') : t(locale, 'cx.track.mapOff')}
        </T>
      </View>
    </>
  );
}

function Delivered({
  locale,
  stop,
  onRated,
}: {
  locale: Locale;
  stop: StopDetail;
  onRated: () => void;
}) {
  const router = useRouter();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);
  const missed = stop.status === 'MISSED' || stop.status === 'FAILED';
  const qty = qtyText(stop.qty, '', stop.product);

  const submit = () => {
    const text = [...tags, comment.trim()]
      .filter((part) => part.length > 0)
      .join(' · ')
      .slice(0, 280);
    setBusy(true);
    setError('');
    void authed((token) => rateStop(token, stop.id, stars, text))
      .then(onRated)
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <Row gap={12}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: missed ? color.dangerStrong : color.success,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={missed ? 'x' : 'check'} size={22} tint="white" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T f="bold" size={18}>
            {missed ? t(locale, 'cx.done.missed') : t(locale, 'cx.done.delivered')}
          </T>
          <T size={13} tint="muted">
            {missed
              ? t(locale, 'cx.done.missedNote')
              : stop.rider
                ? fill(locale, 'cx.done.by', { qty, name: stop.rider.name })
                : fill(locale, 'cx.done.byNoName', { qty })}
          </T>
        </View>
      </Row>
      {!missed ? (
        stop.proof?.url && !photoFailed ? (
          <Image
            source={{ uri: stop.proof.url }}
            onError={() => setPhotoFailed(true)}
            accessibilityLabel={t(locale, 'cx.done.proof')}
            style={{ height: 220, borderRadius: 10, backgroundColor: color.tint }}
          />
        ) : (
          <Pressable
            disabled={!stop.proof?.url}
            onPress={() => void Linking.openURL(stop.proof?.url ?? '')}
            style={{
              height: 220,
              borderRadius: 10,
              backgroundColor: color.tint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T f="semibold" size={12} tint="dark">
              {stop.proof?.url ? t(locale, 'cx.done.proofOpen') : t(locale, 'cx.done.proof')}
            </T>
          </Pressable>
        )
      ) : null}
      {!missed && stop.rating ? (
        <Card>
          <Row gap={8} style={{ justifyContent: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Icon
                key={n}
                name="star"
                size={28}
                tint={n <= (stop.rating?.stars ?? 0) ? 'amber' : 'border'}
              />
            ))}
          </Row>
          <T size={14} tint="muted" center>
            {fill(locale, 'cx.done.thanks', { n: stop.rating.stars })}
          </T>
          {stop.rating.comment.length > 0 ? (
            <T size={13} center>
              {stop.rating.comment}
            </T>
          ) : null}
        </Card>
      ) : null}
      {!missed && !stop.rating ? (
        <Card>
          <T f="bold" size={16}>
            {t(locale, 'cx.done.ask')}
          </T>
          <Row gap={8} style={{ justifyContent: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={fill(locale, 'cx.done.star', { n })}
                onPress={() => setStars(n)}
                hitSlop={4}
              >
                <Icon name="star" size={32} tint={n <= stars ? 'amber' : 'border'} />
              </Pressable>
            ))}
          </Row>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {TAGS.map((key) => {
              const label = t(locale, key);
              const on = tags.includes(label);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() =>
                    setTags(on ? tags.filter((tag) => tag !== label) : [...tags, label])
                  }
                  style={{
                    backgroundColor: on ? color.tint : color.subtle,
                    borderRadius: 99,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <T f="semibold" size={13} tint={on ? 'dark' : 'label'}>
                    {label}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder={t(locale, 'cx.done.comment')}
            placeholderTextColor={color.faint}
            multiline
            maxLength={200}
            style={{
              height: 72,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: 10,
              padding: 12,
              fontFamily: 'Inter_400Regular',
              fontSize: 14,
              color: color.ink,
              textAlignVertical: 'top',
            }}
          />
          {error.length > 0 ? (
            <T size={13} tint="danger">
              {error}
            </T>
          ) : null}
          <Btn
            label={t(locale, 'cx.done.submit')}
            disabled={stars === 0 || busy}
            onPress={submit}
          />
        </Card>
      ) : null}
      <Row gap={8} style={{ justifyContent: 'center' }}>
        <T size={14} tint="muted">
          {t(locale, 'cx.done.wrong')}
        </T>
        <LinkText
          label={t(locale, 'cx.done.report')}
          size={14}
          onPress={() => router.push('/support')}
        />
      </Row>
    </>
  );
}

// App 17 · Live tracking and App 18 · Delivered and rating
export default function DeliveryScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const token = useToken();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [stop, setStop] = useState<StopDetail | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!token || id.length === 0) {
      return;
    }
    let active = true;
    const load = () => {
      void authed((access) => loadStop(access, id))
        .then((next) => {
          if (active) {
            setStop(next);
          }
        })
        .catch((caught: unknown) => {
          if (active) {
            setError(fault(caught));
          }
        });
    };
    load();
    const timer = setInterval(load, LIVE_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token, id, tick]);

  const finished =
    stop !== null && ['DELIVERED', 'MISSED', 'FAILED', 'SKIPPED'].includes(stop.status);
  const footer = <CustomerTabs locale={locale} active="track" />;

  if (!stop || finished) {
    return (
      <Shell
        locale={locale}
        bar={
          <AppBar
            title={t(locale, 'cx.done.title')}
            onBack={() => router.back()}
            backLabel={t(locale, 'app.back')}
          />
        }
        footer={footer}
      >
        {stop ? <Delivered locale={locale} stop={stop} onRated={() => setTick(tick + 1)} /> : null}
        {!stop && error.length === 0 ? (
          <T size={14} tint="muted">
            {t(locale, 'app.loading')}
          </T>
        ) : null}
        {error.length > 0 ? (
          <T size={13} tint="danger">
            {error}
          </T>
        ) : null}
        <Spacer />
      </Shell>
    );
  }
  return (
    <Shell locale={locale} tone="white" padX={0} gap={0} footer={footer}>
      <Tracking locale={locale} token={token} stop={stop} />
    </Shell>
  );
}
