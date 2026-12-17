import { Btn, Chips, Picker, RadioCard, Sheet, Txt } from '@zk/mobile-ui';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { pausePlan, skipPlan, type Plan } from './client';
import { DaySheet } from './month';
import { Fault, useAct, useGo, useWords } from './ui';
import { cutoffText, dayText } from './words';

type Choice = 'skip' | 'pause' | 'vacation';

/** Skip one day, pause from a date, or go on to vacation mode. `plans` are the ones that can be paused. */
export function PauseSheet({ open, onClose, plans, from, time, start = 'skip', onDone }: { open: boolean; onClose: () => void; plans: readonly Plan[]; from: string; time: string; start?: Choice; onDone: () => void }) {
  const { locale, w } = useWords();
  const go = useGo();
  const [choice, setChoice] = useState<Choice>(start);
  const [date, setDate] = useState(from);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [picking, setPicking] = useState(false);
  const { busy, error, act } = useAct();

  const confirm = () => {
    if (choice === 'vacation') {
      onClose();
      go('/vacation');
      return;
    }
    act(async () => {
      await (choice === 'skip' ? skipPlan(planId, date) : pausePlan(planId, date));
      onDone();
      onClose();
    });
  };

  if (picking) {
    return <DaySheet open={open} onClose={() => setPicking(false)} title={w('cust.pause.from')} value={date} min={from} onPick={setDate} />;
  }
  return (
    <Sheet open={open} onClose={onClose} title={w('cust.pause.title')} locale={locale} closeLabel={w('cust.common.close')}>
      {plans.length > 1 && choice !== 'vacation' ? (
        <Chips options={plans.map((plan) => ({ value: plan.id, label: `${plan.address} · ${plan.qty} × ${plan.unit}` }))} selected={[planId]} onToggle={setPlanId} />
      ) : null}
      <RadioCard selected={choice === 'skip'} onPress={() => setChoice('skip')} title={w('cust.pause.tomorrow')} detail={w('cust.pause.noCharge', { date: dayText(locale, date) })} />
      <RadioCard selected={choice === 'pause'} onPress={() => setChoice('pause')} title={w('cust.pause.fromDate')} detail={w('cust.pause.until')} />
      <RadioCard selected={choice === 'vacation'} onPress={() => setChoice('vacation')} title={w('cust.pause.vacation')} detail={w('cust.pause.pick')} />
      {choice === 'vacation' ? null : <Picker label={w('cust.pause.from')} value={dayText(locale, date, true)} icon={CalendarDays} onPress={() => setPicking(true)} />}
      <Txt v="caption">{w('cust.pause.rule', { time: cutoffText(locale, time) })}</Txt>
      <Fault text={error} />
      <Btn label={w('cust.common.confirm')} onPress={confirm} disabled={busy || (choice !== 'vacation' && !planId)} />
    </Sheet>
  );
}
