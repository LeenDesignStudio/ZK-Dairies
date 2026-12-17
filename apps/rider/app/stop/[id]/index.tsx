import { t, type MessageKey } from '@zk/i18n';
import { Banner, Btn, Card, CheckRow, CodeBoxes, Empty, Grow, IconTile, Input, KeyValue, Link, Photo, RadioCard, Row, Segmented, Sheet, Stepper, Txt } from '@zk/mobile-ui';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Camera, Check, MapPin, PenLine, Route as RouteIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ApiError, send } from '../../../src/api';
import { isDone, type Route, type Stop } from '../../../src/day';
import { useDeliver } from '../../../src/deliver';
import { changeDraft, draftOf, proofBody, type Draft, type ProofKind } from '../../../src/draft';
import { Page, SyncPill, Waiting } from '../../../src/frame';
import { useLocale } from '../../../src/locale';
import { useRun } from '../../../src/run';
import { amountOf, clock, money, reasonName, say } from '../../../src/text';
import { useStop } from '../../../src/useStop';

export default function StopScreen() {
  const { locale } = useLocale();
  const { route, stop, ready } = useStop();
  if (!stop || !route) {
    return (
      <Page tab="route" back title={t(locale, 'run.tab.route')}>
        {ready ? <Empty icon={RouteIcon} title={t(locale, 'run.stopMissing')} /> : <Waiting />}
      </Page>
    );
  }
  return isDone(stop) ? <FinishedStop route={route} stop={stop} /> : <OpenStop route={route} stop={stop} />;
}

function useHeader(route: Route, stop: Stop) {
  const { locale } = useLocale();
  return { eyebrow: say(locale, 'run.stopOf', { number: stop.index, total: route.stops.length }), title: stop.name };
}

function FinishedStop({ route, stop }: { route: Route; stop: Stop }) {
  const { locale } = useLocale();
  const { act } = useRun();
  const [error, setError] = useState('');
  const failed = stop.status === 'FAILED';
  const retry = () => {
    setError('');
    void act(`/run/stops/${stop.id}/retry`, {}, { action: 'RETRY', name: stop.name, stopId: stop.id }).catch((caught: unknown) =>
      setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')),
    );
  };
  return (
    <Page
      tab="route"
      back
      {...useHeader(route, stop)}
      right={<SyncPill />}
      footer={failed ? <Btn kind="secondary" label={t(locale, 'run.tryAgain')} onPress={retry} /> : undefined}
    >
      <Banner
        tone={failed ? 'danger' : 'success'}
        icon={failed ? undefined : Check}
        text={failed ? say(locale, 'run.failedAt', { reason: reasonName(locale, stop.reason) }) : say(locale, 'run.deliveredAt', { time: stop.doneAt ? clock(locale, stop.doneAt) : '' })}
      />
      <Card>
        <Items stop={stop} />
        <Txt v="small">{stop.address}</Txt>
      </Card>
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
    </Page>
  );
}

function Items({ stop }: { stop: Stop }) {
  return (
    <>
      <Txt v="strong">{`${amountOf(stop.qty, stop.unit)} ${stop.product}`}</Txt>
      {stop.extras.map((extra) => (
        <Txt key={`${extra.name}${extra.unit}`} v="strong">{`+ ${amountOf(extra.qty, extra.unit)} ${extra.name}`}</Txt>
      ))}
    </>
  );
}

function OpenStop({ route, stop }: { route: Route; stop: Stop }) {
  const router = useRouter();
  const { locale } = useLocale();
  const [draft, setDraft] = useState<Draft>(() => draftOf(stop.id));
  const [failing, setFailing] = useState(false);
  const { deliver, busy, error, setError } = useDeliver(stop);

  useFocusEffect(
    useCallback(() => {
      setDraft(draftOf(stop.id));
    }, [stop.id]),
  );

  // Cash that was saved before a failed try has left the draft.
  useEffect(() => {
    setDraft(draftOf(stop.id));
  }, [error, stop.id]);

  const change = (next: Partial<Draft>) => {
    setError('');
    setDraft(changeDraft(stop.id, next));
  };

  return (
    <Page
      tab="route"
      back
      bare
      {...useHeader(route, stop)}
      right={<SyncPill />}
      footer={
        <>
          <Btn kind="success" icon={Check} label={t(locale, 'run.markDelivered')} onPress={deliver} disabled={busy || !draft.handed || !route.loaded || proofBody(draft) === null} />
          <Btn kind="dangerLink" label={t(locale, 'run.couldnt')} onPress={() => setFailing(true)} disabled={!route.loaded} />
        </>
      }
    >
      {route.loaded ? null : <Banner tone="warning" text={t(locale, 'run.loadFirst')} />}
      <HandOver stop={stop} draft={draft} change={change} />
      <Card style={{ gap: 12 }}>
        <Txt v="strong">{t(locale, 'run.proof')}</Txt>
        <Segmented<ProofKind>
          options={[
            { value: 'PHOTO', label: t(locale, 'run.photo') },
            { value: 'SIGNATURE', label: t(locale, 'run.signature') },
            { value: 'OTP', label: t(locale, 'run.otp') },
          ]}
          value={draft.kind}
          onChange={(kind) => change({ kind })}
        />
        {draft.kind === 'OTP' ? <CodeProof stop={stop} draft={draft} change={change} /> : <PictureProof stop={stop} draft={draft} />}
      </Card>
      <Payment stop={stop} draft={draft} change={change} />
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t(locale, 'run.navigate')}
        onPress={() => router.push(`/stop/${stop.id}/map` as Href)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
      >
        <MapPin size={18} color="#5B6B62" strokeWidth={2} />
        <Grow>
          <Txt v="small">{stop.address}</Txt>
        </Grow>
      </Pressable>
      <FailSheet stop={stop} open={failing} onClose={() => setFailing(false)} />
    </Page>
  );
}

type PartProps = { stop: Stop; draft: Draft; change: (next: Partial<Draft>) => void };

function HandOver({ stop, draft, change }: PartProps) {
  const { locale } = useLocale();
  const [less, setLess] = useState(draft.qty !== null);
  return (
    <Card>
      <Txt v="eyebrow">{t(locale, 'run.handOver')}</Txt>
      <CheckRow value={draft.handed} onChange={(handed) => change({ handed })} label={`${amountOf(draft.qty ?? stop.qty, stop.unit)} ${stop.product}`} />
      {stop.extras.map((extra) => (
        <Row key={`${extra.name}${extra.unit}`} gap={10}>
          <Check size={22} color="#15803D" strokeWidth={2.5} />
          <Txt>{`${amountOf(extra.qty, extra.unit)} ${extra.name}`}</Txt>
        </Row>
      ))}
      {stop.qty > 1 && !less ? <Link label={t(locale, 'run.giveLess')} onPress={() => setLess(true)} /> : null}
      {less ? (
        <Stepper
          value={draft.qty ?? stop.qty}
          min={1}
          max={stop.qty}
          onChange={(qty) => change({ qty: qty === stop.qty ? null : qty })}
          less={`${t(locale, 'run.less')} ${stop.product}`}
          more={`${t(locale, 'run.more')} ${stop.product}`}
        />
      ) : null}
    </Card>
  );
}

function PictureProof({ stop, draft }: { stop: Stop; draft: Draft }) {
  const router = useRouter();
  const { locale } = useLocale();
  const photo = draft.kind === 'PHOTO';
  const proof = photo ? draft.photo : draft.signature;
  const open = () => router.push(`/stop/${stop.id}/${photo ? 'photo' : 'signature'}` as Href);
  const label = proof
    ? say(locale, photo ? 'run.photoTaken' : 'run.signed', { time: clock(locale, proof.at) })
    : t(locale, photo ? 'run.takePhoto' : 'run.sign');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={{ gap: 8 }}>
      {proof ? <Photo uri={`data:${proof.contentType};base64,${proof.base64}`} label={label} height={120} /> : null}
      <Row gap={10}>
        <IconTile icon={proof ? Check : photo ? Camera : PenLine} tone={proof ? 'success' : 'brand'} size={40} />
        <Grow>
          <Txt v={proof ? 'small' : 'strong'}>{label}</Txt>
        </Grow>
      </Row>
    </Pressable>
  );
}

function CodeProof({ stop, draft, change }: PartProps) {
  const { locale } = useLocale();
  const [note, setNote] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [asked, setAsked] = useState(false);
  const request = () => {
    setNote(null);
    void send(`/run/stops/${stop.id}/code`, {})
      .then(() => {
        setAsked(true);
        setNote({ tone: 'success', text: t(locale, 'run.otpSent') });
      })
      .catch((caught: unknown) =>
        setNote({ tone: 'danger', text: caught instanceof ApiError ? caught.message || t(locale, 'run.error') : t(locale, 'run.needsSignal') }),
      );
  };
  return (
    <>
      <Txt v="small">{t(locale, 'run.otpLead')}</Txt>
      <CodeBoxes length={4} value={draft.code} onChange={(code) => change({ code })} label={t(locale, 'run.otp')} />
      {asked ? (
        <Row gap={6} style={{ justifyContent: 'center' }}>
          <Txt v="small">{t(locale, 'run.otpAsk')}</Txt>
          <Link label={t(locale, 'run.otpResend')} onPress={request} />
        </Row>
      ) : (
        <Btn small kind="soft" label={t(locale, 'run.otpSend')} onPress={request} />
      )}
      {note ? <Banner tone={note.tone} text={note.text} /> : null}
    </>
  );
}

function Payment({ stop, draft, change }: PartProps) {
  const { locale } = useLocale();
  const wallet = stop.wallet !== null;
  const value = wallet ? say(locale, 'run.wallet', { amount: money(locale, stop.wallet ?? 0) }) : stop.cashDue > 0 ? say(locale, 'run.due', { amount: money(locale, stop.cashDue) }) : t(locale, 'run.noCash');
  return (
    <Card style={{ gap: 12 }}>
      <KeyValue label={t(locale, 'run.payment')} value={value} />
      <Input label={t(locale, wallet ? 'run.addToWallet' : 'run.cashForBill')} value={draft.cash} onChangeText={(cash) => change({ cash })} placeholder="0" prefix="PKR" keyboard="decimal-pad" maxLength={10} />
    </Card>
  );
}

const REASONS: readonly { value: string; title: MessageKey; detail?: MessageKey }[] = [
  { value: 'nobody_home', title: 'run.reason.nobody_home', detail: 'run.reason.nobodyLead' },
  { value: 'refused', title: 'run.reason.refused' },
  { value: 'wrong_address', title: 'run.reason.wrong_address' },
  { value: 'short_stock', title: 'run.reason.short_stock' },
  { value: 'unsafe', title: 'run.reason.unsafe' },
];

function FailSheet({ stop, open, onClose }: { stop: Stop; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const [reason, setReason] = useState('nobody_home');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = (later: boolean) => {
    setBusy(true);
    setError('');
    const extra = note.trim().length > 0 ? { note: note.trim() } : {};
    const sent = later
      ? act(`/run/stops/${stop.id}/later`, extra, { action: 'LATER', name: stop.name, extra: reason, stopId: stop.id })
      : act(`/run/stops/${stop.id}/fail`, { reason, ...extra }, { action: 'FAIL', name: stop.name, extra: reason, stopId: stop.id });
    void sent
      .then(() => {
        onClose();
        router.dismissTo('/route' as Href);
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  return (
    <Sheet open={open} onClose={onClose} title={t(locale, 'run.why')} locale={locale} closeLabel={t(locale, 'run.close')}>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {REASONS.map((row) => (
          <RadioCard key={row.value} selected={reason === row.value} onPress={() => setReason(row.value)} title={t(locale, row.title)} detail={row.detail ? t(locale, row.detail) : undefined} />
        ))}
      </View>
      <Input value={note} onChangeText={setNote} placeholder={t(locale, 'run.notePlaceholder')} maxLength={300} />
      {error.length > 0 ? <Banner tone="danger" text={error} /> : null}
      <Row gap={8}>
        <Btn grow kind="secondary" label={t(locale, 'run.retryLater')} onPress={() => save(true)} disabled={busy} />
        <Btn grow kind="danger" label={t(locale, 'run.markFailed')} onPress={() => save(false)} disabled={busy} />
      </Row>
      <Txt v="caption" center>{t(locale, 'run.failLead')}</Txt>
    </Sheet>
  );
}
