import { Btn, Card, CheckRow, Empty, Grow, Picker, Row, Txt } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { CalendarDays, PlaneTakeoff } from 'lucide-react-native';
import { useState } from 'react';
import { loadHome, loadPlans, startVacation } from '../src/client';
import { daysBetween, shiftIso } from '../src/days';
import { DaySheet } from '../src/month';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';
import { dayText } from '../src/words';

async function loadAll() {
  const [home, plans] = await Promise.all([loadHome(), loadPlans()]);
  return { from: home.cutoff.from, plans: plans.filter((plan) => !plan.onHold) };
}

export default function VacationScreen() {
  const { locale, w } = useWords();
  const router = useRouter();
  const { data, error, offline } = useLoad('vacation', loadAll);
  const [from, setFrom] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [left, setLeft] = useState<string[]>([]);
  const [remind, setRemind] = useState(true);
  const [sheet, setSheet] = useState<'from' | 'back' | null>(null);
  const save = useAct();
  const start = from ?? data?.from ?? '';
  // Milk starts again on the day they are back, so the last day without it is the day before.
  const end = start ? (back && back > start ? back : shiftIso(start, 7)) : '';
  const count = start ? daysBetween(start, end) : 0;
  const chosen = (data?.plans ?? []).filter((plan) => !left.includes(plan.id));
  return (
    <Screen
      title={w('cust.vacation.title')}
      error={error}
      loading={!data}
      offline={offline}
      footer={
        <Btn
          label={count === 1 ? w('cust.vacation.submitOne') : w('cust.vacation.submit', { count })}
          disabled={save.busy || offline !== null || chosen.length === 0}
          onPress={() =>
            save.act(async () => {
              await startVacation({ from: start, to: shiftIso(end, -1), planIds: chosen.map((plan) => plan.id), remind });
              router.replace('/plans');
            })
          }
        />
      }
    >
      <Txt v="lead">{w('cust.vacation.lead')}</Txt>
      {data?.plans.length === 0 ? <Empty icon={PlaneTakeoff} title={w('cust.plans.empty')} /> : null}
      {start ? (
        <Row>
          <Grow>
            <Picker label={w('cust.vacation.from')} value={dayText(locale, start)} icon={CalendarDays} onPress={() => setSheet('from')} />
          </Grow>
          <Grow>
            <Picker label={w('cust.vacation.back')} value={dayText(locale, end)} icon={CalendarDays} onPress={() => setSheet('back')} />
          </Grow>
        </Row>
      ) : null}
      <Card style={{ gap: 2 }}>
        {data?.plans.map((plan) => (
          <CheckRow
            key={plan.id}
            value={!left.includes(plan.id)}
            onChange={(on) => setLeft(on ? left.filter((id) => id !== plan.id) : [...left, plan.id])}
            label={w('cust.vacation.include', { plan: `${plan.address} · ${plan.qty} × ${plan.unit}` })}
          />
        ))}
        <CheckRow value={remind} onChange={setRemind} label={w('cust.vacation.remind')} />
      </Card>
      <Fault text={save.error} />
      {sheet && data ? (
        <DaySheet
          open
          onClose={() => setSheet(null)}
          title={w(sheet === 'from' ? 'cust.vacation.from' : 'cust.vacation.back')}
          value={sheet === 'from' ? start : end}
          min={sheet === 'from' ? data.from : shiftIso(start, 1)}
          onPick={sheet === 'from' ? setFrom : setBack}
        />
      ) : null}
    </Screen>
  );
}
