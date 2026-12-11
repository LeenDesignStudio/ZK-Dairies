import { t, type Locale } from '@zk/i18n';
import {
  AppBar,
  Btn,
  Card,
  color,
  Icon,
  IconBtn,
  Input,
  LinkText,
  Notice,
  Radio,
  Row,
  Segmented,
  Sheet,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { createElement, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { ApiError, request } from '../../src/api';
import { useLocale } from '../../src/locale';
import {
  act,
  errorText,
  fill,
  OPEN,
  qtyText,
  toPaisa,
  type Route,
  type StopDetail,
} from '../../src/rider';
import { readSession } from '../../src/session';
import { deviceStore } from '../../src/store';

type Proof = 'PHOTO' | 'SIGNATURE' | 'OTP';
type Shot = { base64: string; type: string };
type Reason = 'nobody_home' | 'refused' | 'wrong_address' | 'gate_closed' | 'other';

function isStop(value: unknown): value is StopDetail {
  return typeof value === 'object' && value !== null && 'name' in value && 'address' in value;
}

function isNumber(value: unknown): value is { number: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { number?: unknown }).number === 'string'
  );
}

async function nativeShot(): Promise<Shot | null> {
  const picker = await import('expo-image-picker');
  const permission = await picker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return null;
  }
  const shot = await picker.launchCameraAsync({ base64: true, quality: 0.4 });
  const asset = shot.canceled ? undefined : shot.assets[0];
  return asset?.base64 ? { base64: asset.base64, type: 'image/jpeg' } : null;
}

function PhotoBox({
  locale,
  kind,
  shot,
  onShot,
}: {
  locale: Locale;
  kind: 'PHOTO' | 'SIGNATURE';
  shot: Shot | null;
  onShot: (shot: Shot) => void;
}) {
  const label = shot
    ? t(locale, 'rd.stop.photoReady')
    : kind === 'PHOTO'
      ? t(locale, 'rd.stop.takePhoto')
      : t(locale, 'rd.stop.takeSign');
  // On the web a hidden file input covers the box and opens the camera or file picker.
  const input =
    Platform.OS === 'web'
      ? createElement('input', {
          type: 'file',
          accept: 'image/jpeg,image/png,image/webp',
          capture: 'environment',
          style: { position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' },
          onChange: (event: Event) => {
            const target = event.target;
            const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
            if (!file) {
              return;
            }
            const reader = new FileReader();
            reader.onload = () => {
              const text = typeof reader.result === 'string' ? reader.result : '';
              onShot({
                base64: text.includes(',') ? (text.split(',')[1] ?? '') : text,
                type: file.type,
              });
            };
            reader.readAsDataURL(file);
          },
        })
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={Platform.OS === 'web'}
      onPress={() => void nativeShot().then((next) => next && onShot(next))}
      style={{
        height: 120,
        borderRadius: 12,
        backgroundColor: color.tint,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}
    >
      <Icon name={shot ? 'check' : 'camera'} size={28} tint="dark" />
      <T f="semibold" size={13} tint="dark">
        {label}
      </T>
      {input}
    </Pressable>
  );
}

function CodeBoxes({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable
      onPress={() => field.current?.focus()}
      style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}
    >
      {Array.from({ length: 6 }, (_, index) => {
        const active = index === Math.min(value.length, 5);
        return (
          <View
            key={index}
            style={{
              width: 44,
              height: 52,
              borderRadius: 12,
              borderWidth: active ? 2 : 1,
              borderColor: active ? color.brand : color.border,
              backgroundColor: color.white,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T f="bold" size={22}>
              {value[index] ?? ''}
            </T>
          </View>
        );
      })}
      <TextInput
        ref={field}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
      />
    </Pressable>
  );
}

function FailSheet({
  locale,
  id,
  onDone,
  onClose,
}: {
  locale: Locale;
  id: string;
  onDone: (queued: boolean) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<Reason>('nobody_home');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reasons: { value: Reason; title: string; detail?: string }[] = [
    {
      value: 'nobody_home',
      title: t(locale, 'rd.fail.nobody'),
      detail: t(locale, 'rd.fail.nobodyNote'),
    },
    { value: 'refused', title: t(locale, 'rd.fail.refused') },
    { value: 'wrong_address', title: t(locale, 'rd.fail.address') },
    { value: 'gate_closed', title: t(locale, 'rd.fail.gate') },
    { value: 'other', title: t(locale, 'rd.fail.other') },
  ];
  const run = (path: string, body: unknown) => {
    setBusy(true);
    setError('');
    void act(path, body)
      .then((result) => onDone(result === 'queued'))
      .catch((caught: unknown) => setError(errorText(locale, caught)))
      .finally(() => setBusy(false));
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Sheet onClose={onClose}>
        <T f="heading" size={20}>
          {t(locale, 'rd.fail.title')}
        </T>
        {reasons.map((item) => (
          <Radio
            key={item.value}
            on={reason === item.value}
            title={item.title}
            detail={item.detail}
            onPress={() => setReason(item.value)}
          />
        ))}
        {error.length > 0 ? (
          <T size={13} tint="danger">
            {error}
          </T>
        ) : null}
        <Row gap={10}>
          <Btn
            label={t(locale, 'rd.fail.retry')}
            icon="clock"
            kind="secondary"
            full={false}
            style={{ flex: 1 }}
            disabled={busy}
            onPress={() => run(`/run/stops/${id}/retry`, {})}
          />
          <Btn
            label={t(locale, 'rd.fail.mark')}
            kind="dangerOutline"
            full={false}
            style={{ flex: 1 }}
            disabled={busy}
            onPress={() => run(`/run/stops/${id}/fail`, { reason })}
          />
        </Row>
        <T size={12} tint="muted" center>
          {t(locale, 'rd.fail.note')}
        </T>
      </Sheet>
    </Modal>
  );
}

// Rider 05 · At the door, Rider 06 · Customer OTP and Rider 07 · Couldn't deliver
export default function StopScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [stop, setStop] = useState<StopDetail | null>(null);
  const [place, setPlace] = useState<{ n: number; total: number } | null>(null);
  const [handed, setHanded] = useState(false);
  const [proof, setProof] = useState<Proof>('PHOTO');
  const [shot, setShot] = useState<Shot | null>(null);
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [cash, setCash] = useState('');
  const [failing, setFailing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let live = true;
    void (async () => {
      const session = await readSession(deviceStore());
      if (!session) {
        router.replace('/');
        return;
      }
      const [payload, routes] = await Promise.all([
        request(`/run/stops/${id}`, 'GET', session.accessToken),
        request('/run/route', 'GET', session.accessToken),
      ]);
      if (!live || !isStop(payload)) {
        return;
      }
      setStop(payload);
      const all = Array.isArray(routes)
        ? (routes as Route[]).flatMap((route) => route.stops ?? [])
        : [];
      const found = all.find((item) => item.id === id);
      if (found) {
        setPlace({ n: found.position, total: all.length });
      }
    })().catch((caught: unknown) => {
      if (live) {
        setError(caught instanceof Error ? caught.message : t(locale, 'admin.error'));
      }
    });
    return () => {
      live = false;
    };
  }, [id, locale, router]);

  const cashPaisa = cash.trim().length === 0 ? 0 : toPaisa(cash);
  const proofReady = proof === 'OTP' ? code.length === 6 : shot !== null;
  const open = stop ? OPEN.includes(stop.status) : false;

  const call = () => {
    setError('');
    void readSession(deviceStore())
      .then((session) => request(`/run/stops/${id}/call`, 'POST', session?.accessToken, {}))
      .then((payload) => (isNumber(payload) ? Linking.openURL(`tel:${payload.number}`) : undefined))
      .catch((caught: unknown) => setError(errorText(locale, caught)));
  };

  const sendCode = () => {
    setError('');
    void act(`/run/stops/${id}/code`)
      .then(() => setCodeSent(true))
      .catch((caught: unknown) => setError(errorText(locale, caught)));
  };

  const deliver = () => {
    if (!stop || cashPaisa === null) {
      return;
    }
    setBusy(true);
    setError('');
    const body =
      proof === 'OTP'
        ? { kind: 'OTP', code }
        : { kind: proof, fileBase64: shot?.base64, contentType: shot?.type };
    void (async () => {
      const result = await act(`/run/stops/${id}/deliver`, body);
      if (cashPaisa > 0) {
        await act('/run/topup', {
          customerId: stop.customerId,
          amount: cashPaisa,
          key: `topup-${id}-${Date.now().toString(36)}`,
        });
      }
      if (result === 'queued') {
        setNotice(t(locale, 'rd.queued'));
        return;
      }
      router.replace('/route');
    })()
      .catch((caught: unknown) =>
        setError(caught instanceof ApiError ? caught.message : t(locale, 'rd.queued')),
      )
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      locale={locale}
      gap={12}
      padX={16}
      bar={
        <AppBar
          title={stop?.name ?? t(locale, 'admin.loading')}
          greeting={
            place ? fill(locale, 'rd.stop.of', { n: place.n, total: place.total }) : undefined
          }
          onBack={() => router.back()}
          backLabel={t(locale, 'rider.back')}
          right={
            open ? (
              <IconBtn icon="phone" label={t(locale, 'rd.stop.call')} onPress={call} />
            ) : undefined
          }
        />
      }
    >
      {stop && !open ? (
        <Notice>
          <T size={13} tint="dark">
            {t(locale, 'rd.stop.finished')}
          </T>
        </Notice>
      ) : null}
      {stop ? (
        <Card>
          <T f="bold" size={15}>
            {t(locale, 'rd.stop.handOver')}
          </T>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: handed }}
            onPress={() => setHanded(!handed)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: color.dim,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: handed ? 0 : 1,
                borderColor: color.faint,
                backgroundColor: handed ? color.success : color.white,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {handed ? <Icon name="check" size={14} tint="white" /> : null}
            </View>
            <T size={14}>{qtyText(stop.qty, stop.unit, stop.product)}</T>
          </Pressable>
          <T size={13} tint="muted">
            {stop.address}
          </T>
          {stop.instructions.length > 0 ? (
            <View
              style={{
                backgroundColor: color.warningSoft,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
              }}
            >
              <T size={13} style={{ color: '#78350F' }}>
                {stop.instructions}
              </T>
            </View>
          ) : null}
        </Card>
      ) : null}
      {stop && open ? (
        <>
          <Card>
            <T f="bold" size={15}>
              {t(locale, 'rd.stop.proof')}
            </T>
            <Segmented
              value={proof}
              onChange={setProof}
              options={[
                { value: 'PHOTO', label: t(locale, 'rd.stop.photo') },
                { value: 'SIGNATURE', label: t(locale, 'rd.stop.signature') },
                { value: 'OTP', label: t(locale, 'rd.stop.otp') },
              ]}
            />
            {proof === 'OTP' ? (
              <>
                <T size={13} tint="muted" lh={1.4}>
                  {t(locale, 'rd.stop.otpLead')}
                </T>
                {codeSent ? (
                  <>
                    <CodeBoxes value={code} onChange={setCode} />
                    <Row gap={8} style={{ justifyContent: 'center' }}>
                      <T size={13} tint="muted">
                        {t(locale, 'rd.stop.noCode')}
                      </T>
                      <LinkText label={t(locale, 'rd.stop.resend')} onPress={sendCode} />
                    </Row>
                  </>
                ) : (
                  <Btn
                    label={t(locale, 'rd.stop.sendCode')}
                    kind="soft"
                    height={44}
                    onPress={sendCode}
                  />
                )}
              </>
            ) : (
              <PhotoBox locale={locale} kind={proof} shot={shot} onShot={setShot} />
            )}
          </Card>
          <Card>
            <T f="bold" size={15}>
              {t(locale, 'rd.stop.payment')}
            </T>
            <Input
              label={t(locale, 'rd.stop.cashToWallet')}
              value={cash}
              onChangeText={setCash}
              keyboard="decimal-pad"
              placeholder="PKR 0"
              error={cashPaisa === null ? t(locale, 'rider.amount') : undefined}
            />
          </Card>
        </>
      ) : null}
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
      {stop && open ? (
        <>
          <Btn
            label={t(locale, 'rd.stop.delivered')}
            icon="check"
            kind="success"
            height={52}
            disabled={busy || !handed || !proofReady || cashPaisa === null}
            onPress={deliver}
          />
          <Btn
            label={t(locale, 'rd.stop.couldnt')}
            kind="dangerOutline"
            height={44}
            disabled={busy}
            onPress={() => setFailing(true)}
          />
        </>
      ) : null}
      {failing ? (
        <FailSheet
          locale={locale}
          id={id}
          onClose={() => setFailing(false)}
          onDone={(queued) => {
            setFailing(false);
            if (queued) {
              setNotice(t(locale, 'rd.queued'));
              return;
            }
            router.replace('/route');
          }}
        />
      ) : null}
    </Shell>
  );
}
