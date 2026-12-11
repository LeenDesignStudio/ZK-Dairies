import { t, type Locale } from '@zk/i18n';
import {
  Badge,
  Btn,
  Card,
  Checkbox,
  color,
  Label,
  Notice,
  Row,
  Segmented,
  Sheet,
  Shell,
  Spacer,
  Stepper,
  T,
} from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  authed,
  loadPlans,
  loadProducts,
  loadStops,
  resumePlan,
  skipPlan,
  updatePlan,
  vacationPlan,
  type Plan,
  type Stop,
} from '../src/client';
import { shiftIso, todayIso } from '../src/days';
import { fault } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { DateField, dayLabel, Overlay } from '../src/pieces';
import { CustomerTabs, fill, qtyText, slotLabel, toneFor } from '../src/ui';

type Slot = 'MORNING' | 'EVENING';

async function loadAll(token: string) {
  const [plans, stops, products] = await Promise.all([loadPlans(token), loadStops(token), loadProducts()]);
  return { plans, stops, products };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

type DayCell = { iso: string; tone: 'done' | 'missed' | 'today' | 'paused' | 'due'; label: string };

function weekStrip(locale: Locale, stops: Stop[], plans: Plan[]): DayCell[] {
  const today = todayIso();
  const allPaused = plans.length > 0 && plans.every((plan) => plan.status === 'PAUSED');
  return Array.from({ length: 7 }, (_, index) => {
    const iso = shiftIso(today, index - 4);
    const onDay = stops.filter((stop) => stop.date === iso);
    if (iso === today) {
      return { iso, tone: 'today', label: t(locale, 'cx.plans.todayShort') };
    }
    if (onDay.some((stop) => stop.status === 'FAILED' || stop.status === 'MISSED')) {
      return { iso, tone: 'missed', label: t(locale, 'cx.plans.missed') };
    }
    if (onDay.some((stop) => stop.status === 'DELIVERED')) {
      return { iso, tone: 'done', label: t(locale, 'cx.plans.done') };
    }
    if (onDay.length > 0 && onDay.every((stop) => stop.status === 'SKIPPED')) {
      return { iso, tone: 'paused', label: t(locale, 'cx.plans.skippedShort') };
    }
    if (iso > today && allPaused) {
      return { iso, tone: 'paused', label: t(locale, 'cx.plans.pausedShort') };
    }
    return { iso, tone: iso > today ? 'due' : 'paused', label: iso > today ? t(locale, 'cx.plans.due') : '—' };
  });
}

const CELL = {
  done: { fill: color.successSoft, ink: '#14532D' },
  missed: { fill: color.dangerSoft, ink: color.danger },
  today: { fill: color.brand, ink: color.white },
  paused: { fill: color.subtle, ink: color.label },
  due: { fill: color.subtle, ink: color.label },
} as const;

function WeekStrip({ locale, cells }: { locale: Locale; cells: DayCell[] }) {
  return (
    <Row gap={6} align="flex-start">
      {cells.map((cell) => {
        const look = CELL[cell.tone];
        const date = new Date(`${cell.iso}T00:00:00Z`);
        const weekday = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(date);
        return (
          <View key={cell.iso} style={{ flex: 1, backgroundColor: look.fill, borderRadius: 10, paddingVertical: 8, alignItems: 'center', gap: 2 }}>
            <T size={11} center style={{ color: look.ink }}>
              {weekday}
            </T>
            <T f="bold" size={15} center style={{ color: look.ink }}>
              {String(date.getUTCDate())}
            </T>
            <T f="semibold" size={10} center lines={1} style={{ color: look.ink }}>
              {cell.label}
            </T>
          </View>
        );
      })}
    </Row>
  );
}

function PlanEditor({ locale, plan, onChanged, onVacation }: { locale: Locale; plan: Plan; onChanged: () => void; onVacation: () => void }) {
  const [qty, setQty] = useState(plan.qty);
  const [slot, setSlot] = useState<Slot>(plan.slot === 'EVENING' ? 'EVENING' : 'MORNING');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const paused = plan.status === 'PAUSED';

  const save = (nextQty: number, nextSlot: Slot) => {
    setQty(nextQty);
    setSlot(nextSlot);
    setError('');
    void authed((token) => updatePlan(token, plan.id, { qty: nextQty, slot: nextSlot }))
      .then(() => setNote(t(locale, 'cx.plans.saved')))
      .catch((caught: unknown) => {
        setQty(plan.qty);
        setSlot(plan.slot === 'EVENING' ? 'EVENING' : 'MORNING');
        setError(fault(caught));
      });
  };

  const act = (work: (token: string) => Promise<unknown>, done: string) => {
    setError('');
    void authed(work)
      .then(() => {
        setNote(done);
        onChanged();
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Card selected>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <T f="bold" size={16}>
            {plan.address}
          </T>
          <T size={12} tint="muted">
            {`${plan.product} ${plan.unit}`}
          </T>
        </View>
        <Badge label={statusLabel(locale, plan.status)} tone={paused ? 'warning' : toneFor(plan.status)} />
      </Row>
      <Row gap={10} align="flex-end">
        <View style={{ flex: 1, gap: 4 }}>
          <T f="semibold" size={12} tint="label">
            {t(locale, 'cx.plans.perDay')}
          </T>
          <Stepper value={qty} onChange={(value) => save(value, slot)} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T f="semibold" size={12} tint="label">
            {t(locale, 'cx.plans.slot')}
          </T>
          <Segmented
            options={[
              { value: 'MORNING', label: t(locale, 'app.morning') },
              { value: 'EVENING', label: t(locale, 'app.evening') },
            ]}
            value={slot}
            onChange={(value) => save(qty, value)}
          />
        </View>
      </Row>
      <Row gap={8}>
        {paused ? (
          <Btn
            label={t(locale, 'cx.plans.resumeNow')}
            kind="secondary"
            height={44}
            full={false}
            style={{ flex: 1 }}
            onPress={() => act((token) => resumePlan(token, plan.id), t(locale, 'cx.plans.saved'))}
          />
        ) : null}
        <Btn label={t(locale, 'app.vacation')} kind="secondary" height={44} full={false} style={{ flex: 1 }} onPress={onVacation} />
        {!paused ? (
          <Btn
            label={t(locale, 'cx.plans.skipADay')}
            kind="secondary"
            height={44}
            full={false}
            style={{ flex: 1 }}
            onPress={() => act((token) => skipPlan(token, plan.id, shiftIso(todayIso(), 1)), t(locale, 'cx.plans.skippedTomorrow'))}
          />
        ) : null}
      </Row>
      {note.length > 0 ? (
        <T size={12} tint="success">
          {note}
        </T>
      ) : null}
      {error.length > 0 ? (
        <T size={12} tint="danger">
          {error}
        </T>
      ) : null}
    </Card>
  );
}

function VacationSheet({ locale, plans, focus, onClose, onDone }: { locale: Locale; plans: Plan[]; focus: Plan | undefined; onClose: () => void; onDone: (message: string) => void }) {
  const tomorrow = shiftIso(todayIso(), 1);
  const [from, setFrom] = useState(tomorrow);
  const [back, setBack] = useState(shiftIso(tomorrow, 7));
  const [picked, setPicked] = useState<string[]>(focus ? [focus.id] : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = daysBetween(from, back);
  const others = plans.filter((plan) => plan.id !== focus?.id);
  // Opened from Home's Vacation action: every plan is paused.
  const targets = focus ? picked : plans.map((plan) => plan.id);

  const submit = () => {
    if (days < 1 || days > 30) {
      setError(t(locale, 'cx.vac.tooLong'));
      return;
    }
    const last = shiftIso(back, -1);
    setBusy(true);
    setError('');
    void authed((token) => Promise.all(targets.map((id) => vacationPlan(token, id, from, last))))
      .then(() => onDone(fill(locale, 'cx.vac.done', { date: dayLabel(locale, back) })))
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  return (
    <Overlay onClose={onClose}>
      <Sheet onClose={onClose}>
        <T f="heading" size={22}>
          {t(locale, 'cx.vac.title')}
        </T>
        <T size={14} tint="muted" lh={1.4}>
          {t(locale, 'cx.vac.lead')}
        </T>
        <Row gap={10}>
          <DateField
            locale={locale}
            label={t(locale, 'cx.vac.from')}
            value={from}
            first={tomorrow}
            onChange={(iso) => {
              setFrom(iso);
              if (back <= iso) {
                setBack(shiftIso(iso, 1));
              }
            }}
          />
          <DateField locale={locale} label={t(locale, 'cx.vac.backOn')} value={back} first={shiftIso(from, 1)} days={31} onChange={setBack} />
        </Row>
        {(focus ? others : []).map((plan) => (
          <Checkbox
            key={plan.id}
            label={fill(locale, 'cx.vac.alsoPause', { plan: `${plan.address} · ${qtyText(plan.qty, plan.unit)}` })}
            on={picked.includes(plan.id)}
            onChange={(on) => setPicked(on ? [...picked, plan.id] : picked.filter((id) => id !== plan.id))}
          />
        ))}
        {error.length > 0 ? (
          <T size={13} tint="danger">
            {error}
          </T>
        ) : null}
        <View style={{ height: 24 }} />
        <Btn label={fill(locale, 'cx.vac.submit', { n: Math.max(days, 0) })} disabled={busy || targets.length === 0 || days < 1} onPress={submit} />
      </Sheet>
    </Overlay>
  );
}

// App 06 · My plans, with App 08 · Vacation mode as a sheet
export default function SubscriptionsScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ sheet?: string }>();
  const { data, error, reload } = useAuthed(loadAll);
  const [vacationFor, setVacationFor] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const plans = (data?.plans ?? []).filter((plan) => plan.status !== 'CANCELLED');

  useEffect(() => {
    if (params.sheet === 'vacation') {
      setVacationFor('all');
    }
  }, [params.sheet]);

  const focus = plans[0];

  return (
    <Shell
      locale={locale}
      bar={
        <Row gap={12} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
          <View style={{ flex: 1 }}>
            <T f="heading" size={24}>
              {t(locale, 'cx.plans.title')}
            </T>
          </View>
          <Btn label={t(locale, 'cx.plans.new')} icon="plus" height={40} full={false} onPress={() => router.push('/plan-new')} style={{ borderRadius: 8 }} />
        </Row>
      }
      footer={<CustomerTabs locale={locale} active="plans" />}
    >
      {data ? (
        <Card>
          <Label>{t(locale, 'cx.plans.week')}</Label>
          <WeekStrip locale={locale} cells={weekStrip(locale, data.stops, plans)} />
        </Card>
      ) : null}

      {focus ? (
        <PlanEditor key={`${focus.id}-${focus.status}-${focus.qty}-${focus.slot}`} locale={locale} plan={focus} onChanged={reload} onVacation={() => setVacationFor(focus.id)} />
      ) : null}

      {plans.slice(1).map((plan) => (
        <Card key={plan.id} onPress={() => setVacationFor(plan.id)}>
          <Row>
            <View style={{ flex: 1, gap: 2 }}>
              <T f="bold" size={16}>
                {plan.address}
              </T>
              <T size={13} tint="muted">
                {`${qtyText(plan.qty, plan.unit)} · ${slotLabel(locale, plan.slot).toLowerCase()} · ${t(locale, 'cx.plans.everyDay')}`}
              </T>
            </View>
            <Badge label={statusLabel(locale, plan.status)} tone={plan.status === 'PAUSED' ? 'warning' : toneFor(plan.status)} />
          </Row>
        </Card>
      ))}

      {data && plans.length === 0 ? (
        <Card>
          <T size={14} tint="muted">
            {t(locale, 'cx.plans.empty')}
          </T>
          <Btn label={t(locale, 'cx.plans.new')} icon="plus" kind="soft" height={44} onPress={() => router.push('/plan-new')} />
        </Card>
      ) : null}

      {message.length > 0 ? <Notice>{message}</Notice> : null}
      <Notice>{t(locale, 'cx.plans.changesNote')}</Notice>
      <Spacer />
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}

      {vacationFor !== null ? (
        <VacationSheet
          locale={locale}
          plans={plans}
          focus={vacationFor === 'all' ? undefined : plans.find((plan) => plan.id === vacationFor)}
          onClose={() => setVacationFor(null)}
          onDone={(text) => {
            setVacationFor(null);
            setMessage(text);
            reload();
          }}
        />
      ) : null}
    </Shell>
  );
}
