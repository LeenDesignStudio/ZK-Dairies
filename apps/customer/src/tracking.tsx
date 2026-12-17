import { Badge, Banner, Btn, Card, Chips, Empty, Grow, IconButton, IconTile, Input, Photo, Row, Scaffold, Txt, Avatar, Header, brand, dark, font, initials, line, muted, white } from '@zk/mobile-ui';
import { LIVE_REFRESH_MS } from '@zk/shared';
import { Check, MapPin, MessageCircle, PenLine, Phone, ShieldCheck, Star } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { callRider, loadStop, rateStop, type StopDetail } from './client';
import { stepOf } from './track-steps';
import { TrackMap } from './track-map';
import type { TrackPoint } from './track-map.shared';
import { Fault, Screen, useAct, useBack, useGo, useLoad, useTabs, useWords } from './ui';
import { clock, dayText, statusText } from './words';
import { todayIso } from './days';

const MAP_HEIGHT = 340;
const TAGS = [
  { value: 'ON_TIME', label: 'cust.track.onTime' },
  { value: 'FRESH', label: 'cust.track.fresh' },
  { value: 'POLITE', label: 'cust.track.polite' },
  { value: 'LATE', label: 'cust.track.late' },
  { value: 'LEAKED', label: 'cust.track.leaked' },
] as const;
type Tag = (typeof TAGS)[number]['value'];

function point(place: { lat: string; lng: string } | null): TrackPoint | null {
  const lat = Number(place?.lat ?? Number.NaN);
  const lng = Number(place?.lng ?? Number.NaN);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** One delivery: the live map while the rider is out, then proof and rating once it has arrived. */
export function Tracking({ id, top }: { id: string; top?: boolean }) {
  const { w } = useWords();
  const { data, error, offline, reload } = useLoad(`stop-${id}`, () => loadStop(id), LIVE_REFRESH_MS);
  if (!data) {
    return <Screen tab="track" top={top} title={w('cust.track.title')} error={error} loading>{null}</Screen>;
  }
  return data.status === 'OUT' ? <Live stop={data} top={top} /> : <Arrived stop={data} top={top} offline={offline} reload={reload} />;
}

function Live({ stop, top }: { stop: StopDetail; top?: boolean }) {
  const { locale, w } = useWords();
  const go = useGo();
  const tabs = useTabs();
  const back = useBack('/home');
  const insets = useSafeAreaInsets();
  const { busy, error, act } = useAct();
  const step = stepOf(stop);
  const eta = stop.rider?.etaSeconds ?? null;
  const name = stop.rider?.name ?? stop.riderName ?? '';
  const away = stop.stopsAway === null ? null : stop.stopsAway === 0 ? w('app.track.nextStop') : stop.stopsAway === 1 ? w('app.track.stopAway') : w('app.track.stopsAway', { count: stop.stopsAway });
  const steps = [
    stop.loadedAt ? w('app.track.loadedAt', { time: clock(locale, new Date(stop.loadedAt), false) }) : w('app.track.loaded'),
    w('app.track.onTheWay'),
    w('app.track.nearYou'),
    w('app.track.delivered'),
  ];
  return (
    <Scaffold locale={locale} surface={white} tabs={tabs} active="track">
      <View style={{ marginHorizontal: -20, marginTop: -(insets.top + 16) }}>
        <TrackMap rider={point(stop.rider)} home={point(stop.home)} initials={initials(name)} height={MAP_HEIGHT} />
        {top ? null : (
          <View style={{ position: 'absolute', top: insets.top + 16, start: 20 }}>
            <Header title="" back={back} backLabel={w('cust.common.back')} />
          </View>
        )}
      </View>
      <Row>
        <Grow>
          {eta === null ? null : <Txt v="small">{w('app.track.arriving')}</Txt>}
          <Txt v="display">{eta === null ? statusText(locale, stop.status) : clock(locale, new Date(Date.now() + eta * 1000))}</Txt>
        </Grow>
        {away ? <Badge label={away} /> : null}
      </Row>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {steps.map((label, index) => (
          <View key={label} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: index < step ? brand : index === step ? '#7FC59A' : line }} />
            <Text style={{ fontFamily: index === step ? font.bold : font.body, fontSize: 11, color: index === step ? dark : muted, textAlign: locale === 'ur' ? 'right' : 'left' }}>{label}</Text>
          </View>
        ))}
      </View>
      {name ? (
        <>
          <Card>
            <Row>
              <Avatar name={name} />
              <Grow>
                <Txt v="strong" lines={1}>{name}</Txt>
                <Txt v="caption" lines={1}>{w('app.track.yourRider', { items: `${stop.qty} × ${stop.unit}` })}</Txt>
              </Grow>
              <IconButton icon={Phone} label={w('app.track.call')} onPress={() => (busy ? undefined : act(async () => Linking.openURL(`tel:${(await callRider(stop.id)).number}`)))} />
              <IconButton icon={MessageCircle} label={w('app.track.chat')} onPress={() => go(`/support/new?about=RIDER&delivery=${stop.id}`)} />
            </Row>
          </Card>
          <Txt v="caption">{w('app.track.masked')}</Txt>
        </>
      ) : (
        <Txt v="small">{w('app.track.noRider')}</Txt>
      )}
      <Fault text={error} />
    </Scaffold>
  );
}

function Arrived({ stop, top, offline, reload }: { stop: StopDetail; top?: boolean; offline: string | null; reload: () => void }) {
  const { locale, w } = useWords();
  const go = useGo();
  const items = `${stop.qty} × ${stop.unit}`;
  const done = stop.status === 'DELIVERED';
  const title = stop.date === todayIso() ? w('cust.track.title') : dayText(locale, stop.date);
  return (
    <Screen tab="track" top={top} title={title} offline={offline}>
      <Card>
        <Row>
          <IconTile icon={done ? Check : MapPin} tone={done ? 'success' : 'neutral'} size={44} round solid={done} />
          <Grow>
            <Txt v="h3">{done && stop.deliveredAt ? w('cust.track.at', { time: clock(locale, new Date(stop.deliveredAt)) }) : statusText(locale, stop.status)}</Txt>
            <Txt v="small">{done ? (stop.riderName ? w('cust.track.left', { items, rider: stop.riderName }) : w('cust.track.leftPlain', { items })) : `${items} ${stop.product}`}</Txt>
          </Grow>
        </Row>
      </Card>
      {stop.proof ? <Proof proof={stop.proof} /> : null}
      {done ? stop.rating ? <Rated stars={stop.rating.stars} comment={stop.rating.comment} /> : <RateForm stop={stop} off={offline !== null} onDone={reload} /> : null}
      <Card>
        <Row>
          <Grow>
            <Txt v="strong">{w('cust.track.wrong')}</Txt>
          </Grow>
          <Btn small kind="secondary" label={w('cust.cal.problem')} onPress={() => go(`/support/new?delivery=${stop.id}&about=${done ? 'QUALITY' : 'MISSED_DELIVERY'}`)} />
        </Row>
      </Card>
    </Screen>
  );
}

function Proof({ proof }: { proof: { type: string; url: string | null } }) {
  const { w } = useWords();
  if (proof.type === 'PHOTO') {
    return <Photo uri={proof.url} label={w('cust.track.proof')} height={180} />;
  }
  return <Banner icon={proof.type === 'SIGNATURE' ? PenLine : ShieldCheck} text={w(proof.type === 'SIGNATURE' ? 'cust.track.signature' : 'cust.track.codeProof')} />;
}

function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  const { w } = useWords();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable key={star} accessibilityRole="button" accessibilityLabel={w('cust.track.star', { count: star })} accessibilityState={{ selected: star === value }} testID={`star-${star}`} disabled={!onChange} onPress={() => onChange?.(star)} style={{ padding: 4 }}>
          <Star size={32} color={star <= value ? '#F5A524' : '#CCD6D0'} fill={star <= value ? '#F5A524' : 'transparent'} strokeWidth={1.5} />
        </Pressable>
      ))}
    </View>
  );
}

function Rated({ stars, comment }: { stars: number; comment: string }) {
  const { w } = useWords();
  return (
    <Card>
      <Txt v="strong">{w('cust.track.thanks')}</Txt>
      <Stars value={stars} />
      {comment ? <Txt v="small">{comment}</Txt> : null}
    </Card>
  );
}

function RateForm({ stop, off, onDone }: { stop: StopDetail; off: boolean; onDone: () => void }) {
  const { w } = useWords();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<Tag[]>([]);
  const [comment, setComment] = useState('');
  const { busy, error, act } = useAct();
  return (
    <Card style={{ gap: 12 }}>
      <Txt v="strong">{w('cust.track.how')}</Txt>
      <Stars value={stars} onChange={setStars} />
      <Chips options={TAGS.map((tag) => ({ value: tag.value, label: w(tag.label) }))} selected={tags} onToggle={(tag) => setTags(tags.includes(tag) ? tags.filter((item) => item !== tag) : [...tags, tag])} />
      <Input placeholder={w('cust.track.comment')} value={comment} onChangeText={setComment} maxLength={280} multiline />
      <Fault text={error} />
      <Btn
        label={w('cust.track.submit')}
        disabled={busy || off || stars === 0}
        onPress={() =>
          act(async () => {
            await rateStop(stop.id, { stars, tags, ...(comment.trim() ? { comment: comment.trim() } : {}) });
            onDone();
          })
        }
      />
    </Card>
  );
}

export function NothingToTrack() {
  const { w } = useWords();
  return (
    <Screen tab="track" top title={w('cust.tab.track')}>
      <Empty icon={MapPin} title={w('cust.track.none')} detail={w('cust.track.noneLead')} />
    </Screen>
  );
}
