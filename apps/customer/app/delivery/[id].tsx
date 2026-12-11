import { direction, t, type Locale } from '@zk/i18n';
import { AlignProvider, Button, Field } from '@zk/mobile-ui';
import { BUSINESS_TIME_ZONE, LIVE_REFRESH_MS } from '@zk/shared';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import backIcon from '../../assets/icons/back.svg';
import chatIcon from '../../assets/icons/chat.svg';
import phoneIcon from '../../assets/icons/phone.svg';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authed, callRider, loadStop, rateStop, type StopDetail } from '../../src/client';
import { fault, useToken } from '../../src/gate';
import { statusLabel } from '../../src/labels';
import { useLocale } from '../../src/locale';
import { TrackMap, type TrackPoint } from '../../src/track-map';


const MAP_HEIGHT = 400;
const NEAR_SECONDS = 5 * 60;

const C = {
  ink: '#0E2218',
  muted: '#4A5A52',
  green: '#00803A',
  greenDark: '#0A4026',
  greenSoft: '#7FC59A',
  badge: '#D3ECDC',
  track: '#E2E9E5',
  card: '#F8FAF9',
  border: '#CCD6D0',
} as const;

function point(lat: string | undefined, lng: string | undefined): TrackPoint | null {
  const a = Number(lat);
  const b = Number(lng);
  return lat && lng && Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase();
}

function clock(locale: Locale, date: Date, withPeriod: boolean): string {
  const parts = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-PK', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: BUSINESS_TIME_ZONE,
  }).formatToParts(date);
  return parts
    .filter((part) => withPeriod || (part.type !== 'dayPeriod' && !(part.type === 'literal' && part.value.trim() === '')))
    .map((part) => (part.type === 'dayPeriod' ? part.value.toLowerCase() : part.value))
    .join('')
    .trim();
}

/** Which of the four steps (loaded, on the way, near you, delivered) is current. -1 when none has started. */
function stepOf(stop: StopDetail): number {
  if (stop.status === 'DELIVERED') {
    return 3;
  }
  if (stop.status === 'OUT') {
    const near = (stop.stopsAway !== null && stop.stopsAway <= 1) || (stop.rider?.etaSeconds !== null && stop.rider?.etaSeconds !== undefined && stop.rider.etaSeconds <= NEAR_SECONDS);
    return near ? 2 : 1;
  }
  return stop.loadedAt ? 0 : -1;
}

function IconButton({ icon, label, onPress }: { icon: number; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }}
    >
      <Image source={icon} style={{ width: 20, height: 20 }} contentFit="contain" />
    </Pressable>
  );
}

export default function DeliveryScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [stop, setStop] = useState<StopDetail | null>(null);
  const [stars, setStars] = useState('5');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const rtl = direction(locale) === 'rtl';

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
  }, [token, id]);

  const rate = () => {
    const score = Number(stars);
    if (!token || !Number.isInteger(score) || score < 1 || score > 5) {
      setError(t(locale, 'app.error'));
      return;
    }
    setError('');
    void authed((access) => rateStop(access, id, score, comment))
      .then(() => authed((access) => loadStop(access, id)))
      .then(setStop)
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const call = () => {
    setError('');
    void authed((access) => callRider(access, id))
      .then((number) => Linking.openURL(`tel:${number}`))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const rider = point(stop?.rider?.lat, stop?.rider?.lng);
  const home = point(stop?.home?.lat, stop?.home?.lng);
  const riderName = stop?.rider?.name ?? '';
  const step = stop ? stepOf(stop) : -1;
  const eta = stop?.rider?.etaSeconds ?? null;

  const headline = !stop
    ? t(locale, 'app.loading')
    : stop.status === 'DELIVERED'
      ? t(locale, 'app.track.delivered')
      : stop.status === 'OUT' && eta !== null
        ? clock(locale, new Date(Date.now() + eta * 1000), true)
        : statusLabel(locale, stop.status);
  const showArriving = stop?.status === 'OUT' && eta !== null;

  const badge =
    stop?.status !== 'OUT' || stop.stopsAway === null
      ? null
      : stop.stopsAway === 0
        ? t(locale, 'app.track.nextStop')
        : stop.stopsAway === 1
          ? t(locale, 'app.track.stopAway')
          : t(locale, 'app.track.stopsAway').replace('{count}', String(stop.stopsAway));

  const steps = [
    stop?.loadedAt ? t(locale, 'app.track.loadedAt').replace('{time}', clock(locale, new Date(stop.loadedAt), false)) : t(locale, 'app.track.loaded'),
    t(locale, 'app.track.onTheWay'),
    t(locale, 'app.track.nearYou'),
    t(locale, 'app.track.delivered'),
  ];
  const segment = (index: number): string => {
    if (step === 3 || index < step) {
      return C.green;
    }
    return index === step ? C.greenSoft : C.track;
  };

  return (
    <AlignProvider locale={locale}>
      <ScrollView style={{ flex: 1, backgroundColor: '#FFFFFF' }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center' }} bounces={false}>
        <View style={{ direction: rtl ? 'rtl' : 'ltr', flex: 1, width: '100%', maxWidth: 480 }}>
          <View style={{ height: MAP_HEIGHT }}>
            <TrackMap rider={rider} home={home} initials={initials(riderName)} height={MAP_HEIGHT} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(locale, 'app.back')}
              onPress={() => router.back()}
              style={{ position: 'absolute', top: insets.top + 16, start: 16, width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
            >
              <Image source={backIcon} style={{ width: 20, height: 20, transform: [{ scaleX: rtl ? -1 : 1 }] }} contentFit="contain" />
            </Pressable>
          </View>

          <View style={{ flex: 1, gap: 14, padding: 20, paddingBottom: 20 + insets.bottom, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#FFFFFF' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                {showArriving ? <Text style={{ fontSize: 13, color: C.muted }}>{t(locale, 'app.track.arriving')}</Text> : null}
                <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink }}>{headline}</Text>
              </View>
              {badge ? (
                <View style={{ backgroundColor: C.badge, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: C.greenDark }}>{badge}</Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              {steps.map((label, index) => (
                <View key={label} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: segment(index) }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {steps.map((label, index) => (
                <Text key={label} style={{ flex: 1, fontSize: 11, fontWeight: index === step ? '700' : '400', color: index === step ? C.greenDark : C.muted }}>
                  {label}
                </Text>
              ))}
            </View>

            {stop?.rider ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.card }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>{initials(riderName)}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }} numberOfLines={1}>{riderName}</Text>
                  <Text style={{ fontSize: 12, color: C.muted }} numberOfLines={1}>
                    {t(locale, 'app.track.yourRider').replace('{items}', `${stop.qty} × ${stop.product}`)}
                  </Text>
                </View>
                {stop.status === 'OUT' ? <IconButton icon={phoneIcon} label={t(locale, 'app.track.call')} onPress={call} /> : null}
                <IconButton icon={chatIcon} label={t(locale, 'app.track.chat')} onPress={() => router.push('/support')} />
              </View>
            ) : stop ? (
              <Text style={{ fontSize: 13, color: C.muted }}>{t(locale, 'app.track.noRider')}</Text>
            ) : null}

            {stop?.rider ? <Text style={{ fontSize: 12, lineHeight: 17, color: C.muted }}>{t(locale, 'app.track.masked')}</Text> : null}
            {error.length > 0 ? <Text style={{ fontSize: 13, color: '#B42318' }}>{error}</Text> : null}

            {stop?.status === 'DELIVERED' ? (
              <View style={{ marginTop: 8 }}>
                {stop.proof?.url ? <Button label={t(locale, 'app.proof')} onPress={() => void Linking.openURL(stop.proof?.url ?? '')} /> : null}
                {stop.rating ? (
                  <Text style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>{`${t(locale, 'app.rate')} ${stop.rating.stars}${stop.rating.comment ? ` · ${stop.rating.comment}` : ''}`}</Text>
                ) : (
                  <>
                    <Field label={t(locale, 'app.rate')} value={stars} onChangeText={setStars} keyboard="number-pad" />
                    <Field label={t(locale, 'app.comment')} value={comment} onChangeText={setComment} />
                    <Button label={t(locale, 'app.rate')} onPress={rate} />
                  </>
                )}
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </AlignProvider>
  );
}
