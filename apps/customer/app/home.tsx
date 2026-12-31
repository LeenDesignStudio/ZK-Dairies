import { Badge, Btn, Card, Grow, IconButton, Link, Photo, Row, Txt, brand, dark, danger, font, ink, muted, soft, white, type Icon } from '@zk/mobile-ui';
import { formatRupees, LIVE_REFRESH_MS } from '@zk/shared';
import { Bell, CirclePause, Headphones, PlaneTakeoff, ShoppingBag } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { loadHome, loadPlans, loadProducts, loadStop, loadWallet, skipPlan, type HomeStop } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { PauseSheet } from '../src/pause';
import { enablePush } from '../src/push';
import { Fault, Screen, Section, useAct, useGo, useLoad, useWords } from '../src/ui';
import { clock, cutoffText, dayText, slotText, statusText } from '../src/words';
import { toneOf } from '../src/tone';

async function loadAll() {
  const [home, wallet, plans, products] = await Promise.all([loadHome(), loadWallet(), loadPlans(), loadProducts()]);
  const out = home.today.find((stop) => stop.status === 'OUT');
  const live = out ? await loadStop(out.id).catch(() => null) : null;
  return { home, wallet, plans, addons: products.filter((item) => item.addon), live };
}

export default function HomeScreen() {
  // Signed in: ask for notification permission once and register this phone for push.
  useEffect(() => {
    void enablePush().catch(() => undefined);
  }, []);
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline, reload } = useLoad('home-screen', loadAll, LIVE_REFRESH_MS);
  const [pausing, setPausing] = useState(false);
  const skip = useAct();
  const home = data?.home;
  const tomorrow = shiftIso(todayIso(), 1);
  const open = home ? home.cutoff.from <= tomorrow : false;
  const days = data?.wallet.daysLeft ?? null;
  const pausable = data?.plans.filter((plan) => plan.status === 'ACTIVE') ?? [];
  const held = data?.wallet.onHold === true;

  const bell = (
    <View>
      <IconButton icon={Bell} label={w('cust.notes.title')} onPress={() => go('/notifications')} />
      {home && home.unread > 0 ? <View style={{ position: 'absolute', top: 10, end: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: danger, borderWidth: 1.5, borderColor: white }} /> : null}
    </View>
  );

  const live = data?.live?.rider ? data.live : null;
  const riderLine = live?.rider
    ? [
        live.stopsAway ? w('cust.home.riderAway', { name: live.rider.name, count: live.stopsAway }) : w('cust.home.riderNext', { name: live.rider.name }),
        live.rider.etaSeconds === null ? null : w('cust.home.eta', { time: clock(locale, new Date(Date.now() + live.rider.etaSeconds * 1000)) }),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <Screen tab="home" top eyebrow={w('cust.home.greeting')} title={home?.name ?? ''} right={bell} error={error} loading={!data} offline={offline}>
      {home && data ? (
        <>
          <View style={{ borderRadius: 18, padding: 18, gap: 8, backgroundColor: dark }}>
            <Row>
              <Grow>
                <Txt v="small" color="#C5DDCF">{w('cust.home.balance')}</Txt>
                <Text style={{ fontFamily: font.display, fontSize: 28, color: white, textAlign: locale === 'ur' ? 'right' : 'left' }}>{formatRupees(home.balance)}</Text>
              </Grow>
              {offline ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={w('cust.wallet.topUp')} onPress={() => go('/top-up')} style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 12, backgroundColor: white, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.bold, fontSize: 14, color: brand }}>{w('cust.wallet.topUp')}</Text>
                </Pressable>
              )}
            </Row>
            {offline ? (
              <Txt v="small" color="#C5DDCF">{w('cust.offline.updated', { time: clock(locale, new Date(offline)) })}</Txt>
            ) : days === null ? null : (
              <Txt v="small" color="#C5DDCF">{days === 1 ? w('cust.home.day') : w('cust.home.days', { count: days })}</Txt>
            )}
          </View>

          {data.plans.length === 0 ? (
            <Card>
              <Txt v="h3">{w('cust.home.start')}</Txt>
              <Txt v="small">{w('cust.home.startLead')}</Txt>
              <Btn label={w('cust.plans.new')} onPress={() => go('/plan/new')} />
            </Card>
          ) : null}

          {home.today.length === 0 && data.plans.length > 0 ? <Day title={w('cust.home.today')} empty={w('cust.home.none')} /> : null}
          {home.today.map((stop) => (
            <Day key={stop.id} title={`${w('cust.home.today')} · ${slotText(locale, stop.slot)}`} stop={stop}>
              {stop.status === 'OUT' && riderLine && live?.id === stop.id ? <Txt v="small">{riderLine}</Txt> : null}
              {offline ? null : stop.status === 'OUT' ? (
                <Btn small label={w('cust.home.track')} onPress={() => go(`/delivery/${stop.id}`)} />
              ) : stop.status === 'DELIVERED' ? (
                <Btn small kind="secondary" label={w('cust.home.seeDelivery')} onPress={() => go(`/delivery/${stop.id}`)} />
              ) : null}
            </Day>
          ))}

          {held ? (
            <Card>
              <Row>
                <Grow>
                  <Section>{w('cust.home.tomorrow')}</Section>
                </Grow>
                <Badge tone="warning" label={w('cust.plan.onHold')} />
              </Row>
              <Txt v="small">{w('cust.low.hold', { time: cutoffText(locale, home.cutoff.time) })}</Txt>
              <Btn small label={w('cust.low.action')} onPress={() => go('/top-up')} disabled={offline !== null} />
            </Card>
          ) : home.tomorrow.length === 0 && data.plans.length > 0 ? (
            <Day title={w('cust.home.tomorrow')} empty={w('cust.home.noneTomorrow')} />
          ) : (
            home.tomorrow.map((stop) => (
              <Card key={stop.id}>
                <Section>{w('cust.home.tomorrow')}</Section>
                <Row>
                  <Grow>
                    <Txt v="strong">{`${stop.qty} × ${stop.unit} · ${slotText(locale, stop.slot)}`}</Txt>
                    <Txt v="caption">{open ? w('cust.home.until', { time: cutoffText(locale, home.cutoff.time) }) : w('cust.home.closed')}</Txt>
                  </Grow>
                  {stop.status === 'SCHEDULED' && open && !offline ? (
                    <Btn
                      small
                      kind="secondary"
                      label={w('cust.home.skip')}
                      disabled={skip.busy}
                      onPress={() =>
                        skip.act(async () => {
                          await skipPlan(stop.subscriptionId, tomorrow);
                          reload();
                        })
                      }
                    />
                  ) : stop.status === 'SCHEDULED' ? null : (
                    <Badge tone={toneOf(stop.status)} label={statusText(locale, stop.status)} />
                  )}
                </Row>
              </Card>
            ))
          )}
          <Fault text={skip.error} />

          {offline ? (
            <>
              <Txt v="small" center>{w('cust.offline.limits')}</Txt>
              <Btn kind="secondary" label={w('cust.common.retry')} onPress={reload} />
            </>
          ) : (
            <>
              <Row gap={8}>
                <Quick icon={ShoppingBag} label={w('cust.home.addon')} onPress={() => go('/shop')} />
                <Quick icon={CirclePause} label={w('cust.home.pause')} onPress={() => (pausable.length > 0 ? setPausing(true) : go('/plans'))} />
                <Quick icon={PlaneTakeoff} label={w('cust.home.vacation')} onPress={() => go('/vacation')} />
                <Quick icon={Headphones} label={w('cust.home.support')} onPress={() => go('/support')} />
              </Row>
              {data.addons.length > 0 && data.plans.length > 0 ? (
                <>
                  <Row>
                    <Grow>
                      <Section>{w('cust.home.addTo', { day: open ? w('cust.home.tomorrow') : dayText(locale, home.cutoff.from) })}</Section>
                    </Grow>
                    <Link label={w('cust.wallet.seeAll')} onPress={() => go('/shop')} />
                  </Row>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
                    {data.addons.map((item) => (
                      <Card key={item.id} style={{ width: 136, padding: 10 }} label={`${item.name} ${item.unit}`} onPress={() => go(`/order/new?add=${item.id}`)}>
                        <Photo uri={item.imageUrl} label={item.name} height={72} />
                        <Txt v="label" lines={1}>{`${item.name} ${item.unit}`}</Txt>
                        <Txt v="small">{formatRupees(item.price)}</Txt>
                      </Card>
                    ))}
                  </ScrollView>
                </>
              ) : null}
            </>
          )}
          {pausing ? <PauseSheet open onClose={() => setPausing(false)} plans={pausable} from={home.cutoff.from} time={home.cutoff.time} onDone={reload} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

function Day({ title, stop, empty, children }: { title: string; stop?: HomeStop; empty?: string; children?: React.ReactNode }) {
  const { locale } = useWords();
  return (
    <Card>
      <Row>
        <Grow>
          <Section>{title}</Section>
        </Grow>
        {stop ? <Badge tone={toneOf(stop.status)} label={statusText(locale, stop.status)} /> : null}
      </Row>
      {stop ? <Txt v="h3">{`${stop.qty} × ${stop.unit} ${stop.product}`}</Txt> : <Txt color={muted}>{empty ?? ''}</Txt>}
      {children}
    </Card>
  );
}

function Quick({ icon: Glyph, label, onPress }: { icon: Icon; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: 1, minHeight: 72, gap: 6, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
      <Glyph size={20} color={brand} strokeWidth={2} />
      <Text numberOfLines={1} style={{ fontFamily: font.semi, fontSize: 12, color: ink }}>{label}</Text>
    </Pressable>
  );
}
