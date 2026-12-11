import { t, type Locale } from '@zk/i18n';
import {
  Badge,
  Btn,
  Card,
  color,
  Icon,
  Input,
  Label,
  LinkText,
  Notice,
  Row,
  Sheet,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, TextInput, View } from 'react-native';
import { useLocale } from '../src/locale';
import {
  act,
  errorText,
  fill,
  initials,
  OPEN,
  RiderTabs,
  rupees,
  slotText,
  toPaisa,
  today,
  useRun,
  type Run,
} from '../src/rider';
import { clearSession } from '../src/session';
import { openShift } from '../src/shift';
import { deviceStore } from '../src/store';
import { stopTracking } from '../src/track';

function DetailRow({
  label,
  value,
  tint,
}: {
  label: string;
  value: string;
  tint?: 'success' | 'warning' | 'ink';
}) {
  return (
    <Row>
      <T size={14} tint="muted">
        {label}
      </T>
      <Spacer />
      <T f="semibold" size={14} tint={tint ?? 'ink'}>
        {value}
      </T>
    </Row>
  );
}

function ReportSheet({ locale, onClose }: { locale: Locale; onClose: (sent: boolean) => void }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = (kind: 'ISSUE' | 'EMERGENCY') => {
    setBusy(true);
    setError('');
    void act('/run/report', { kind, body: body.trim() })
      .then(() => onClose(true))
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={() => onClose(false)}>
      <Sheet onClose={() => onClose(false)}>
        <T f="heading" size={20}>
          {t(locale, 'rd.end.reportLead')}
        </T>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={500}
          autoFocus
          style={{
            height: 96,
            borderWidth: 1,
            borderColor: color.border,
            borderRadius: 10,
            padding: 12,
            fontFamily: 'Inter_400Regular',
            fontSize: 15,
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
          label={t(locale, 'rd.end.report')}
          disabled={busy || body.trim().length === 0}
          onPress={() => send('ISSUE')}
        />
        <Btn
          label={t(locale, 'rd.end.emergency')}
          kind="danger"
          disabled={busy || body.trim().length === 0}
          onPress={() => send('EMERGENCY')}
        />
      </Sheet>
    </Modal>
  );
}

function StartShift({
  locale,
  run,
  onStarted,
}: {
  locale: Locale;
  run: Run;
  onStarted: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stops = run.routes.flatMap((route) => route.stops);
  const pouches = stops.reduce((sum, stop) => sum + stop.qty, 0);
  const first = stops.find((stop) => OPEN.includes(stop.status));
  const slots = [...new Set(run.routes.map((route) => slotText(locale, route.slot)))].join(' · ');
  const done = stops.filter((stop) => !OPEN.includes(stop.status)).length;

  const start = () => {
    setBusy(true);
    setError('');
    void openShift(t(locale, 'rider.locationTitle'), t(locale, 'rd.locBody'))
      .then((opened) => {
        if (!opened) {
          setError(t(locale, 'rd.locDenied'));
          return;
        }
        onStarted();
      })
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <Card>
        <Row>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: color.brand,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T f="bold" size={14} tint="white">
              {initials(run.home.name)}
            </T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T f="bold" size={18}>
              {run.home.name}
            </T>
            <T size={13} tint="muted">
              {slots.length > 0 ? slots : t(locale, 'rider.noRoute')}
            </T>
          </View>
          <Badge label={t(locale, 'rd.offShift')} tone="neutral" />
        </Row>
      </Card>
      <Card>
        <Label>{t(locale, 'rd.today')}</Label>
        <Row>
          {[
            [String(stops.length), t(locale, 'rd.stops')],
            [String(pouches), t(locale, 'rd.pouches')],
            [String(done), t(locale, 'rd.done')],
          ].map(([value, label]) => (
            <View key={label} style={{ flex: 1, gap: 2 }}>
              <T f="bold" size={24}>
                {value}
              </T>
              <T size={12} tint="muted">
                {label}
              </T>
            </View>
          ))}
        </Row>
        {first ? (
          <DetailRow
            label={t(locale, 'rd.firstStop')}
            value={`${first.name} · ${first.address.split(',')[0] ?? ''}`}
          />
        ) : null}
      </Card>
      <View
        style={{
          backgroundColor: color.soft,
          borderWidth: 1,
          borderColor: '#A9D9BA',
          borderRadius: 16,
          padding: 16,
        }}
      >
        <Row gap={10} align="flex-start">
          <Icon name="pin" size={20} tint="brand" />
          <View style={{ flex: 1, gap: 2 }}>
            <T f="bold" size={14}>
              {t(locale, 'rd.locTitle')}
            </T>
            <T size={12} tint="muted" lh={1.4}>
              {t(locale, 'rd.locBody')}
            </T>
          </View>
        </Row>
      </View>
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Spacer />
      <Btn
        label={t(locale, 'rd.startShift')}
        icon="clock"
        kind="success"
        height={56}
        disabled={busy}
        onPress={start}
      />
      <View style={{ alignItems: 'center' }}>
        <LinkText
          label={t(locale, 'rd.signOut')}
          size={14}
          onPress={() => {
            void clearSession(deviceStore()).then(() => router.replace('/'));
          }}
        />
      </View>
    </>
  );
}

function EndShift({ locale, run, onEnded }: { locale: Locale; run: Run; onEnded: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reporting, setReporting] = useState(false);
  const expected = Math.max(0, run.home.collected - run.home.handed);
  const [handed, setHanded] = useState(expected > 0 ? String(expected / 100) : '');
  const stops = run.routes.flatMap((route) => route.stops);
  const delivered = run.home.delivered;
  const onTime = delivered > 0 ? Math.round((run.home.onTime / delivered) * 100) : 0;
  const amount = handed.trim().length === 0 ? 0 : toPaisa(handed);

  const end = () => {
    if (amount === null) {
      return;
    }
    setBusy(true);
    setError('');
    void (async () => {
      if (amount > 0) {
        await act('/run/handover', { amount });
      }
      await stopTracking();
      const result = await act('/run/shift', { action: 'end' });
      if (result === 'queued') {
        setNotice(t(locale, 'rd.queued'));
      }
      onEnded();
    })()
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      {run.pending === 0 ? (
        <View style={{ backgroundColor: color.successSoft, borderRadius: 14, padding: 14, gap: 4 }}>
          <Row gap={8}>
            <Icon name="check" size={20} tint="success" />
            <T f="bold" size={14} style={{ color: '#14532D' }}>
              {t(locale, 'rd.end.synced')}
            </T>
          </Row>
          <T size={12} style={{ color: '#14532D' }}>
            {fill(locale, 'rd.end.stopsNote', { n: stops.length })}
          </T>
        </View>
      ) : (
        <View style={{ backgroundColor: color.warningSoft, borderRadius: 14, padding: 14, gap: 4 }}>
          <Row gap={8}>
            <Icon name="wifioff" size={18} tint="warning" />
            <T f="bold" size={14} style={{ color: '#78350F' }}>
              {fill(locale, 'rd.end.pending', { n: run.pending })}
            </T>
          </Row>
          <T size={12} style={{ color: '#78350F' }}>
            {t(locale, 'rd.end.pendingNote')}
          </T>
        </View>
      )}
      <Card>
        <T f="bold" size={15}>
          {t(locale, 'rd.end.summary')}
        </T>
        <DetailRow
          label={t(locale, 'rd.end.delivered')}
          value={fill(locale, 'rd.end.of', { a: delivered, b: stops.length })}
        />
        <DetailRow
          label={t(locale, 'rd.end.failed')}
          value={String(run.home.failed)}
          tint={run.home.failed > 0 ? 'warning' : 'ink'}
        />
        <DetailRow label={t(locale, 'rd.end.onTime')} value={`${onTime}%`} tint="success" />
        {run.home.rating !== null ? (
          <DetailRow label={t(locale, 'rd.end.rating')} value={`${run.home.rating} / 5`} />
        ) : null}
      </Card>
      <Card>
        <T f="bold" size={15}>
          {t(locale, 'rd.end.handTitle')}
        </T>
        <DetailRow label={t(locale, 'rd.end.expected')} value={rupees(expected, locale)} />
        <Input
          label={t(locale, 'rd.end.handed')}
          value={handed}
          onChangeText={setHanded}
          keyboard="decimal-pad"
          error={amount === null ? t(locale, 'rider.amount') : undefined}
        />
      </Card>
      {notice.length > 0 ? (
        <Notice tone="warning">
          <T size={13}>{notice}</T>
        </Notice>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Spacer />
      <Btn
        label={t(locale, 'rd.end.confirm')}
        icon="lock"
        height={52}
        disabled={busy || amount === null}
        onPress={end}
      />
      <View style={{ alignItems: 'center' }}>
        <LinkText label={t(locale, 'rd.end.report')} size={14} onPress={() => setReporting(true)} />
      </View>
      {reporting ? (
        <ReportSheet
          locale={locale}
          onClose={(sent) => {
            setReporting(false);
            if (sent) {
              setNotice(t(locale, 'rd.end.reportSent'));
            }
          }}
        />
      ) : null}
    </>
  );
}

// Rider 02 · Start shift and Rider 09 · End shift
export default function ShiftScreen() {
  const { locale } = useLocale();
  const router = useRouter();
  const { data, error, reload } = useRun();
  const open = data?.home.shiftOpen ?? false;
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Karachi',
    }).format(new Date()),
  );
  const greeting = data
    ? fill(locale, hour < 12 ? 'rd.morning' : 'rd.hello', {
        name: data.home.name.split(' ')[0] ?? data.home.name,
      })
    : '';

  return (
    <Shell
      locale={locale}
      bar={
        <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, gap: 2 }}>
          <T size={12} tint="muted">
            {today(locale, true)}
          </T>
          <T f="heading" size={24}>
            {open ? t(locale, 'rd.end.title') : greeting}
          </T>
        </View>
      }
      footer={<RiderTabs locale={locale} active="shift" />}
    >
      {data && !open ? (
        <StartShift locale={locale} run={data} onStarted={() => router.replace('/load')} />
      ) : null}
      {data && open ? <EndShift locale={locale} run={data} onEnded={reload} /> : null}
      {!data && error.length === 0 ? (
        <T size={14} tint="muted">
          {t(locale, 'admin.loading')}
        </T>
      ) : null}
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
    </Shell>
  );
}
