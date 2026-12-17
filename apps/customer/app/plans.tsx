import { Badge, Btn, Card, Empty, Grow, Link, Row, Segmented, Stepper, Txt, brand, danger, dangerSoft, fill, font, muted, soft, success, successSoft, tint, warning, warningSoft } from '@zk/mobile-ui';
import { CalendarDays, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { loadHome, loadPlans, loadStops, resumePlan, savePlan, type Plan, type Slot, type Stop } from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { PauseSheet } from '../src/pause';
import { Fault, Screen, Section, useAct, useGo, useLoad, useWords } from '../src/ui';
import { cutoffText, shortDay, slotText, weekdayText } from '../src/words';

async function loadAll() {
  const today = todayIso();
  const [home, plans, stops] = await Promise.all([loadHome(), loadPlans(), loadStops(shiftIso(today, -4), shiftIso(today, 2))]);
  return { cutoff: home.cutoff, plans, stops };
}

/** The worst thing that happened on a day decides its colour. */
export function dayStatus(stops: readonly Stop[], iso: string): string | null {
  const day = stops.filter((stop) => stop.date === iso).map((stop) => stop.status);
  return ['MISSED', 'FAILED', 'OUT', 'DELIVERED', 'SCHEDULED', 'SKIPPED'].find((status) => day.includes(status)) ?? null;
}

export default function PlansScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const { data, error, offline, reload } = useLoad('plans-screen', loadAll);
  const [skipping, setSkipping] = useState<Plan | null>(null);
  const today = todayIso();
  const week = Array.from({ length: 7 }, (_, index) => shiftIso(today, index - 4));

  const cell = (iso: string): { label: string; back: string; text: string } => {
    if (iso === today) {
      return { label: w('cust.home.today'), back: tint, text: brand };
    }
    const status = dayStatus(data?.stops ?? [], iso);
    if (status === 'DELIVERED') {
      return { label: w('cust.plans.done'), back: successSoft, text: success };
    }
    if (status === 'MISSED' || status === 'FAILED') {
      return { label: w('cust.cal.missed'), back: dangerSoft, text: danger };
    }
    const paused = data?.plans.some((plan) => plan.pause && plan.pause.from <= iso && plan.pause.to >= iso);
    if (status === 'SKIPPED' || paused) {
      return { label: w('cust.status.paused'), back: warningSoft, text: warning };
    }
    return { label: status ? w('cust.plans.planned') : '–', back: status ? soft : fill, text: status ? brand : muted };
  };

  return (
    <Screen
      tab="plans"
      top
      title={w('cust.plans.title')}
      right={<Btn small kind="soft" icon={Plus} label={w('cust.plans.new')} onPress={() => go('/plan/new')} />}
      error={error}
      loading={!data}
      offline={offline}
    >
      {data && data.plans.length === 0 ? (
        <Empty icon={CalendarDays} title={w('cust.plans.empty')} detail={w('cust.home.startLead')} />
      ) : data ? (
        <>
          <Card>
            <Row>
              <Grow>
                <Section>{w('cust.plans.week')}</Section>
              </Grow>
              <Link label={w('cust.plans.calendar')} onPress={() => go('/calendar')} />
            </Row>
            <Row gap={4}>
              {week.map((iso) => {
                const look = cell(iso);
                return (
                  <View key={iso} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 10, backgroundColor: look.back }}>
                    <Txt v="caption" center>{weekdayText(locale, iso)}</Txt>
                    <Txt v="strong" center>{String(Number(iso.slice(8)))}</Txt>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.semi, fontSize: 10, color: look.text }}>{look.label}</Text>
                  </View>
                );
              })}
            </Row>
          </Card>
          {data.plans.map((plan) => (
            <PlanCard key={`${plan.id}-${plan.qty}-${plan.slot}`} plan={plan} offline={offline !== null} onChanged={reload} onSkip={() => setSkipping(plan)} />
          ))}
          <Txt v="caption">{w('cust.plans.hint', { time: cutoffText(locale, data.cutoff.time) })}</Txt>
          {skipping ? <PauseSheet open onClose={() => setSkipping(null)} plans={[skipping]} from={data.cutoff.from} time={data.cutoff.time} onDone={reload} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

function PlanCard({ plan, offline, onChanged, onSkip }: { plan: Plan; offline: boolean; onChanged: () => void; onSkip: () => void }) {
  const { locale, w } = useWords();
  const go = useGo();
  const { busy, error, act } = useAct();
  const [qty, setQty] = useState(plan.qty);
  const [slot, setSlot] = useState<Slot>(plan.slot === 'EVENING' ? 'EVENING' : 'MORNING');
  const changed = qty !== plan.qty || slot !== plan.slot;
  const pause = plan.pause;
  const badge = plan.onHold
    ? w('cust.plan.onHold')
    : pause && pause.kind !== 'skip'
      ? pause.openEnded
        ? w('cust.plans.pausedOpen', { from: shortDay(locale, pause.from) })
        : w('cust.plans.pausedRange', { from: shortDay(locale, pause.from), to: shortDay(locale, pause.to) })
      : w('cust.status.active');
  const paused = plan.onHold || (pause !== null && pause.kind !== 'skip');
  return (
    <Card>
      <Row>
        <Grow>
          <Txt v="strong">{`${plan.address} · ${plan.zone}`}</Txt>
        </Grow>
        <Badge tone={paused ? 'warning' : 'success'} label={badge} />
      </Row>
      <Txt v="small">{`${plan.product} ${plan.unit}${plan.days.length === 7 ? ` · ${w('cust.plans.everyDay')}` : ''}`}</Txt>
      <Row style={{ alignItems: 'flex-start' }}>
        <Grow gap={6}>
          <Txt v="label">{w('cust.plans.perDay')}</Txt>
          <Stepper value={qty} onChange={setQty} less={w('cust.common.less')} more={w('cust.common.more')} />
        </Grow>
        <Grow>
          <Segmented
            label={w('cust.plans.slot')}
            options={plan.slots.map((item) => ({ value: item === 'EVENING' ? ('EVENING' as const) : ('MORNING' as const), label: slotText(locale, item) }))}
            value={slot}
            onChange={setSlot}
          />
        </Grow>
      </Row>
      <Fault text={error} />
      {changed ? (
        <Btn
          small
          label={w('cust.common.saveChanges')}
          disabled={busy || offline}
          onPress={() =>
            act(async () => {
              await savePlan(plan.id, { qty, slot });
              onChanged();
            })
          }
        />
      ) : null}
      <Row gap={8}>
        {plan.onHold ? (
          <Btn small grow label={w('cust.low.action')} onPress={() => go('/top-up')} disabled={offline} />
        ) : paused ? (
          <Btn
            small
            grow
            label={w('cust.plans.resume')}
            disabled={busy || offline}
            onPress={() =>
              act(async () => {
                await resumePlan(plan.id);
                onChanged();
              })
            }
          />
        ) : (
          <Btn small grow kind="secondary" label={w('cust.plans.skip')} onPress={onSkip} disabled={offline} />
        )}
        <Btn small grow kind="secondary" label={w('cust.plans.vacation')} onPress={() => go('/vacation')} disabled={offline} />
      </Row>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <Link label={w('cust.plans.details')} onPress={() => go(`/plan/${plan.id}`)} />
      </View>
    </Card>
  );
}
