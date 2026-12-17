import { t, type MessageKey } from '@zk/i18n';
import { Banner, Btn, Card, Chips, IconTile, Input, KeyValue, Picker, RadioCard, Row, Sheet, Txt, Grow } from '@zk/mobile-ui';
import { useRouter, type Href } from 'expo-router';
import { Check, ChevronDown, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { ApiError } from '../src/api';
import { isDone, type Day } from '../src/day';
import { Page, Waiting } from '../src/frame';
import { useLocale } from '../src/locale';
import { useRun } from '../src/run';
import { clock, dayLabel, duration, money, paisaOf, reasonName, rupeesText, say } from '../src/text';
import { stopTracking } from '../src/track';

const REASONS = ['CUSTOMER_SHORT', 'NO_CHANGE', 'FUEL_OR_REPAIR', 'LOST', 'OTHER'] as const;
type Reason = (typeof REASONS)[number];

const ROLES: Record<string, MessageKey> = { SUPER_ADMIN: 'run.role.SUPER_ADMIN', OPS_MANAGER: 'run.role.OPS_MANAGER', DISPATCHER: 'run.role.DISPATCHER' };

export default function EndScreen() {
  const { locale } = useLocale();
  const { day } = useRun();
  if (!day) {
    return (
      <Page tab="shift" back title={t(locale, 'run.end')}>
        <Waiting />
      </Page>
    );
  }
  return <EndForm day={day} />;
}

function EndForm({ day }: { day: Day }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const { home } = day;
  const now = new Date();
  const left = Math.max(0, home.collected - home.handed);
  const [typed, setTyped] = useState<string | null>(null);
  const [receiver, setReceiver] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const stops = day.routes.flatMap((route) => route.stops);
  const open = stops.filter((stop) => !isDone(stop)).length;
  const text = typed ?? rupeesText(left);
  const amount = paisaOf(text);
  const gap = amount === null ? 0 : amount - left;
  const needsCash = !home.closed && (left > 0 || gap !== 0);
  const ready = open === 0 && (!needsCash || (amount !== null && receiver.length > 0 && (gap === 0 || reason !== null)));

  const finish = async () => {
    if (needsCash && amount !== null) {
      // The server keeps the total for the day, so earlier handovers are added in.
      await act(
        '/run/handover',
        { amount: home.handed + amount, receivedById: receiver, ...(gap === 0 || !reason ? {} : { reason }), ...(note.trim().length > 0 ? { note: note.trim() } : {}) },
        { action: 'HANDOVER', extra: money(locale, amount) },
      );
    }
    await act('/run/shift', { action: 'end', at: new Date().toISOString() }, { action: 'SHIFT_END' });
    await stopTracking();
    router.dismissTo('/shift' as Href);
  };

  const confirm = () => {
    setBusy(true);
    setError('');
    void finish()
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  const chosen = home.receivers.find((row) => row.id === receiver);
  const roleOf = (role: string) => (ROLES[role] ? t(locale, ROLES[role]) : '');
  return (
    <Page
      tab="shift"
      back
      eyebrow={`${dayLabel(locale, now)} · ${clock(locale, now)}`}
      title={t(locale, 'run.end')}
      footer={<Btn kind="dark" label={t(locale, needsCash ? 'run.end.confirm' : 'run.end')} onPress={confirm} disabled={!ready || busy} />}
    >
      <SyncCard total={stops.length} />
      {open > 0 ? <Banner tone="warning" text={say(locale, 'run.end.open', { count: open })} /> : null}
      <Summary day={day} total={stops.length} />
      <Card style={{ gap: 12 }}>
        <Txt v="h3">{t(locale, 'run.end.handover')}</Txt>
        {home.closed ? <Banner tone="neutral" text={t(locale, 'run.end.closed')} /> : null}
        <KeyValue label={t(locale, 'run.end.expected')} value={money(locale, left)} />
        {home.handed > 0 ? <KeyValue label={t(locale, 'run.end.already')} value={money(locale, home.handed)} /> : null}
        {home.closed ? null : (
          <>
            <Input label={t(locale, 'run.end.amount')} value={text} onChangeText={setTyped} keyboard="decimal-pad" maxLength={10} error={amount === null ? t(locale, 'run.cash.bad') : undefined} />
            {gap !== 0 ? (
              <>
                <Txt v="label">{say(locale, gap < 0 ? 'run.end.gap' : 'run.end.extra', { amount: money(locale, Math.abs(gap)) })}</Txt>
                <Chips<Reason> options={REASONS.map((value) => ({ value, label: t(locale, `run.cashReason.${value}`) }))} selected={reason ? [reason] : []} onToggle={setReason} />
                <Input value={note} onChangeText={setNote} placeholder={t(locale, 'run.notePlaceholder')} maxLength={300} />
              </>
            ) : null}
            {needsCash ? (
              <Picker
                label={t(locale, 'run.end.receiver')}
                value={chosen ? `${chosen.name} · ${roleOf(chosen.role)}` : t(locale, 'run.end.choose')}
                icon={ChevronDown}
                onPress={() => setChoosing(true)}
              />
            ) : null}
          </>
        )}
      </Card>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title={t(locale, 'run.end.receiver')} locale={locale} closeLabel={t(locale, 'run.close')}>
        {home.receivers.map((row) => (
          <RadioCard
            key={row.id}
            selected={row.id === receiver}
            title={row.name}
            detail={roleOf(row.role)}
            onPress={() => {
              setReceiver(row.id);
              setChoosing(false);
            }}
          />
        ))}
      </Sheet>
    </Page>
  );
}

function SyncCard({ total }: { total: number }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { waiting, syncedAt } = useRun();
  const clear = waiting === 0;
  return (
    <Card onPress={() => router.push('/sync' as Href)} label={t(locale, 'run.sync.title')}>
      <Row>
        <IconTile icon={clear ? Check : RefreshCw} tone={clear ? 'success' : 'warning'} size={36} round />
        <Grow>
          <Txt v="strong">{clear ? t(locale, 'run.end.synced') : say(locale, 'run.end.waiting', { count: waiting })}</Txt>
          <Txt v="caption">
            {clear ? say(locale, 'run.end.syncedLead', { count: total, time: syncedAt ? clock(locale, syncedAt) : t(locale, 'run.none') }) : t(locale, 'run.end.waitingLead')}
          </Txt>
        </Grow>
      </Row>
    </Card>
  );
}

function Summary({ day, total }: { day: Day; total: number }) {
  const { locale } = useLocale();
  const { home } = day;
  const failed = home.failed > 0 ? `${home.failed} · ${reasonName(locale, home.failReason)}` : '0';
  const skipped = home.skipped > 0 ? `${home.skipped} · ${t(locale, 'run.end.paused')}` : '0';
  return (
    <Card style={{ gap: 10 }}>
      <Txt v="h3">{t(locale, 'run.end.summary')}</Txt>
      <KeyValue label={t(locale, 'run.end.delivered')} value={say(locale, 'run.of', { part: home.delivered, whole: total })} />
      <KeyValue label={t(locale, 'run.end.failed')} value={failed} />
      <KeyValue label={t(locale, 'run.end.skipped')} value={skipped} />
      <KeyValue label={t(locale, 'run.end.returned')} value={String(home.returned)} />
      <KeyValue label={t(locale, 'run.end.duration')} value={duration(locale, home.minutes)} />
      <KeyValue label={t(locale, 'run.end.rate')} value={home.onTimeRate === null ? t(locale, 'run.none') : `${home.onTimeRate}%`} />
    </Card>
  );
}
