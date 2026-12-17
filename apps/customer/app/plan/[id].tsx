import { Badge, Banner, Btn, Card, Grow, Input, KeyValue, Row, Segmented, Sheet, Stepper, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { cancelPlan, loadHome, loadPlans, resumePlan, savePlan, type Plan, type Slot } from '../../src/client';
import { PauseSheet } from '../../src/pause';
import { Fault, Screen, useAct, useLoad, useWords } from '../../src/ui';
import { Weekdays } from '../../src/weekdays';
import { dayText, slotText, statusText } from '../../src/words';

async function loadAll() {
  const [home, plans] = await Promise.all([loadHome(), loadPlans()]);
  return { cutoff: home.cutoff, plans };
}

export default function PlanScreen() {
  const { w } = useWords();
  const params = useLocalSearchParams<{ id?: string }>();
  const { data, error, offline, reload } = useLoad('plan', loadAll);
  const plan = data?.plans.find((row) => row.id === params.id);
  if (!data || !plan) {
    return <Screen tab="plans" title={w('cust.plan.title')} error={error || (data ? w('cust.plans.empty') : '')} loading={!data}>{null}</Screen>;
  }
  return <PlanForm key={`${plan.id}-${plan.qty}-${plan.slot}-${plan.days.join('')}`} plan={plan} cutoff={data.cutoff} offline={offline} reload={reload} />;
}

function PlanForm({ plan, cutoff, offline, reload }: { plan: Plan; cutoff: { time: string; from: string }; offline: string | null; reload: () => void }) {
  const { locale, w } = useWords();
  const router = useRouter();
  const [qty, setQty] = useState(plan.qty);
  const [slot, setSlot] = useState<Slot>(plan.slot === 'EVENING' ? 'EVENING' : 'MORNING');
  const [days, setDays] = useState(plan.days);
  const [sheet, setSheet] = useState<'pause' | 'cancel' | null>(null);
  const [reason, setReason] = useState('');
  const { busy, error, act } = useAct();
  const paused = plan.status === 'PAUSED' || (plan.pause !== null && plan.pause.kind !== 'skip');
  const changed = qty !== plan.qty || slot !== plan.slot || days.join('') !== plan.days.join('');
  const off = busy || offline !== null;
  return (
    <Screen tab="plans" title={w('cust.plan.title')} offline={offline}>
      <Card>
        <Row>
          <Grow>
            <Txt v="h3">{`${plan.product} ${plan.unit}`}</Txt>
          </Grow>
          <Badge tone={paused ? 'warning' : 'success'} label={plan.onHold ? w('cust.plan.onHold') : statusText(locale, paused ? 'PAUSED' : 'ACTIVE')} />
        </Row>
        <Txt v="small">{`${plan.address} · ${plan.zone}`}</Txt>
        <KeyValue label={w('cust.plan.since')} value={dayText(locale, plan.startDate, true)} />
        <KeyValue label={w('cust.plan.price')} value={`${formatRupees(plan.price)} / ${plan.unit}`} />
      </Card>
      <View style={{ gap: 6 }}>
        <Txt v="label">{w('cust.plan.qty')}</Txt>
        <Stepper value={qty} text={`${qty} × ${plan.unit}`} onChange={setQty} less={w('cust.common.less')} more={w('cust.common.more')} />
      </View>
      <Segmented
        label={w('cust.plan.time')}
        options={plan.slots.map((item) => ({ value: item === 'EVENING' ? ('EVENING' as const) : ('MORNING' as const), label: slotText(locale, item) }))}
        value={slot}
        onChange={setSlot}
      />
      <Weekdays value={days} onChange={setDays} />
      <Banner icon={Info} text={w('cust.plan.startsFrom', { date: dayText(locale, cutoff.from) })} />
      <Fault text={error} />
      <Btn
        label={w('cust.common.saveChanges')}
        disabled={off || !changed || days.length === 0}
        onPress={() =>
          act(async () => {
            await savePlan(plan.id, { qty, slot, days });
            reload();
          })
        }
      />
      <Row>
        {paused && !plan.onHold ? (
          <Btn
            grow
            kind="secondary"
            label={w('cust.plans.resume')}
            disabled={off}
            onPress={() =>
              act(async () => {
                await resumePlan(plan.id);
                reload();
              })
            }
          />
        ) : (
          <Btn grow kind="secondary" label={w('cust.plan.pause')} disabled={off || plan.onHold} onPress={() => setSheet('pause')} />
        )}
        <Btn grow kind="dangerOutline" label={w('cust.plan.cancel')} disabled={off} onPress={() => setSheet('cancel')} />
      </Row>
      {sheet === 'pause' ? <PauseSheet open onClose={() => setSheet(null)} plans={[plan]} from={cutoff.from} time={cutoff.time} start="pause" onDone={reload} /> : null}
      <Sheet open={sheet === 'cancel'} onClose={() => setSheet(null)} title={w('cust.plan.cancelTitle')} locale={locale} closeLabel={w('cust.common.close')}>
        <Txt v="lead">{w('cust.plan.cancelLead')}</Txt>
        <Input label={w('cust.plan.cancelWhy')} value={reason} onChangeText={setReason} maxLength={200} multiline />
        <Fault text={error} />
        <Btn
          kind="danger"
          label={w('cust.plan.cancel')}
          disabled={off}
          onPress={() =>
            act(async () => {
              await cancelPlan(plan.id, reason.trim() || undefined);
              setSheet(null);
              router.replace('/plans');
            })
          }
        />
        <Btn kind="secondary" label={w('cust.plan.keep')} onPress={() => setSheet(null)} />
      </Sheet>
    </Screen>
  );
}
