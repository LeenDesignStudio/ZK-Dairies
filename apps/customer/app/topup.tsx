import { t, type Locale } from '@zk/i18n';
import {
  AppBar,
  Btn,
  Card,
  color,
  Icon,
  LinkText,
  Radio,
  Row,
  Sheet,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, TextInput, View } from 'react-native';
import { deviceConfirmed } from '../src/biometric';
import { authed, loadHome, startTopUp } from '../src/client';
import { fault } from '../src/gate';
import { useAuthed } from '../src/load';
import { useLocale } from '../src/locale';
import { readDevicePin } from '../src/pin';
import { Overlay, PinSheet } from '../src/pieces';
import { fill, methodName, rupees } from '../src/ui';

type Method = 'jazzcash' | 'easypaisa' | 'card' | 'bank';
const PRESETS = [100_000, 300_000, 500_000, 1_000_000];
const MIN = 10_000;
const WAIT_SECONDS = 120;

function ApproveSheet({
  locale,
  method,
  amount,
  url,
  checking,
  note,
  onApproved,
  onCancel,
}: {
  locale: Locale;
  method: Exclude<Method, 'bank'>;
  amount: number;
  url: string;
  checking: boolean;
  note: string;
  onApproved: () => void;
  onCancel: () => void;
}) {
  const [left, setLeft] = useState(WAIT_SECONDS);
  useEffect(() => {
    if (left <= 0) {
      return undefined;
    }
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const name = methodName(locale, method);
  return (
    <Overlay onClose={onCancel}>
      <Sheet onClose={onCancel}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: color.soft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="phone" size={28} tint="brand" />
          </View>
          <T f="heading" size={20} center>
            {method === 'card'
              ? t(locale, 'cx.approve.cardTitle')
              : fill(locale, 'cx.approve.title', { method: name })}
          </T>
          <T size={14} tint="muted" lh={1.4} center>
            {fill(locale, 'cx.approve.body', { amount: rupees(amount, locale), method: name })}
          </T>
          <Row gap={8} style={{ justifyContent: 'center' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.brand }} />
            <T f="semibold" size={13} tint="brand">
              {fill(locale, 'cx.approve.waiting', { clock })}
            </T>
          </Row>
          {note.length > 0 ? (
            <T size={13} tint="warning" center>
              {note}
            </T>
          ) : null}
        </View>
        <View style={{ height: 40 }} />
        <Btn label={t(locale, 'cx.approve.done')} disabled={checking} onPress={onApproved} />
        {url.length > 0 ? (
          <LinkText
            label={t(locale, 'cx.approve.reopen')}
            onPress={() => void Linking.openURL(url)}
          />
        ) : null}
        <Btn label={t(locale, 'cx.approve.cancel')} kind="ghost" height={44} onPress={onCancel} />
      </Sheet>
    </Overlay>
  );
}

// App 12 · Top up, with App 13 · Approve payment as a sheet
export default function TopUpScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data } = useAuthed(loadHome);
  const [amount, setAmount] = useState(300_000);
  const [custom, setCustom] = useState('');
  const [method, setMethod] = useState<Method>('jazzcash');
  const [promo, setPromo] = useState('');
  const [promoOpen, setPromoOpen] = useState(false);
  const [askPin, setAskPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{ url: string; before: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');

  const typed = custom.length > 0 ? Math.round(Number(custom.replace(/[^\d.]/g, '')) * 100) : null;
  const total = typed ?? amount;
  const valid = Number.isFinite(total) && total >= MIN;

  const start = (pin: string) => {
    if (method === 'bank' || !data) {
      return;
    }
    setBusy(true);
    setError('');
    const code = promo.trim().length >= 3 ? promo.trim() : undefined;
    void authed((token) => startTopUp(token, method, total, pin, code))
      .then((url) => {
        setAskPin(false);
        setPending({ url, before: data.balance });
        void Linking.openURL(url);
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const pay = () => {
    if (!valid) {
      setError(t(locale, 'cx.top.min'));
      return;
    }
    if (method === 'bank') {
      router.push({ pathname: '/bank', params: { amount: String(total), code: promo.trim() } });
      return;
    }
    void deviceConfirmed(t(locale, 'app.confirmPay')).then(async (ok) => {
      const saved = ok ? await readDevicePin() : null;
      if (saved) {
        start(saved);
        return;
      }
      setAskPin(true);
    });
  };

  const checkApproved = () => {
    if (!pending) {
      return;
    }
    setChecking(true);
    setNote('');
    void authed(loadHome)
      .then((home) => {
        if (home.balance > pending.before) {
          router.replace({
            pathname: '/topup-done',
            params: {
              amount: String(home.balance - pending.before),
              balance: String(home.balance),
              method,
            },
          });
          return;
        }
        setNote(t(locale, 'cx.approve.notYet'));
      })
      .catch((caught: unknown) => setNote(fault(caught)))
      .finally(() => setChecking(false));
  };

  const methods: { value: Method; title: string; detail: string }[] = [
    { value: 'jazzcash', title: t(locale, 'cx.top.jazz'), detail: t(locale, 'cx.top.mobile') },
    { value: 'easypaisa', title: t(locale, 'cx.top.easy'), detail: t(locale, 'cx.top.mobile') },
    { value: 'card', title: t(locale, 'cx.top.card'), detail: t(locale, 'cx.top.cardNote') },
    { value: 'bank', title: t(locale, 'cx.top.bank'), detail: t(locale, 'cx.top.bankNote') },
  ];

  return (
    <Shell
      locale={locale}
      gap={16}
      bar={
        <AppBar
          title={t(locale, 'cx.top.title')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <View style={{ gap: 8 }}>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'cx.top.amount')}
        </T>
        <View
          style={{
            height: 64,
            borderWidth: 2,
            borderColor: color.brand,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
          }}
        >
          <TextInput
            value={custom.length > 0 ? custom : rupees(amount, locale)}
            onFocus={() => setCustom(custom.length > 0 ? custom : String(amount / 100))}
            onChangeText={(text) => setCustom(text.replace(/[^\d]/g, '').slice(0, 7))}
            keyboardType="number-pad"
            accessibilityLabel={t(locale, 'cx.top.custom')}
            style={{
              fontFamily: 'PlusJakartaSans_700Bold',
              fontSize: 30,
              color: color.ink,
              textAlign: 'center',
              width: '100%',
            }}
          />
        </View>
        <Row gap={8}>
          {PRESETS.map((value) => {
            const on = typed === null && value === amount;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setAmount(value);
                  setCustom('');
                }}
                style={{
                  flex: 1,
                  height: 48,
                  borderRadius: 12,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? color.brand : color.border,
                  backgroundColor: on ? color.soft : color.white,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T f={on ? 'bold' : 'semibold'} size={15} tint={on ? 'dark' : 'ink'} center>
                  {rupees(value, locale).replace(/^PKR\s?/, '')}
                </T>
              </Pressable>
            );
          })}
        </Row>
      </View>

      <View style={{ gap: 8 }}>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'cx.top.payWith')}
        </T>
        {methods.map((item) => (
          <Radio
            key={item.value}
            on={method === item.value}
            title={item.title}
            detail={item.detail}
            onPress={() => setMethod(item.value)}
          />
        ))}
      </View>

      <Row
        gap={8}
        style={{
          height: 48,
          borderWidth: 1,
          borderColor: color.border,
          borderRadius: 12,
          paddingHorizontal: 14,
        }}
      >
        <Icon name="gift" size={18} tint="purple" />
        {promoOpen ? (
          <TextInput
            value={promo}
            onChangeText={(text) => setPromo(text.toUpperCase().slice(0, 20))}
            placeholder={t(locale, 'cx.top.promo')}
            placeholderTextColor={color.faint}
            autoFocus
            autoCapitalize="characters"
            style={{ flex: 1, fontFamily: 'Inter_400Regular', fontSize: 14, color: color.ink }}
          />
        ) : (
          <View style={{ flex: 1 }}>
            <T size={14} tint="muted">
              {promo.length > 0 ? promo : t(locale, 'cx.top.promo')}
            </T>
          </View>
        )}
        <LinkText
          label={
            promoOpen
              ? t(locale, 'cx.top.apply')
              : promo.length > 0
                ? t(locale, 'cx.top.applied')
                : t(locale, 'cx.top.apply')
          }
          size={14}
          onPress={() => setPromoOpen(!promoOpen)}
        />
      </Row>

      <Spacer />
      {error.length > 0 ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      <Btn
        label={
          method === 'bank'
            ? t(locale, 'cx.top.continue')
            : fill(locale, 'cx.top.pay', { amount: rupees(valid ? total : 0, locale) })
        }
        icon={method === 'bank' ? undefined : 'lock'}
        height={52}
        disabled={busy || !valid || !data}
        onPress={pay}
      />
      {method !== 'bank' ? (
        <T size={12} tint="muted" center>
          {t(locale, 'cx.top.confirmNote')}
        </T>
      ) : null}

      {pending ? (
        <>
          <Card>
            <Row>
              <T size={14} tint="muted">
                {t(locale, 'cx.top.amount')}
              </T>
              <Spacer />
              <T f="semibold" size={14}>
                {rupees(total, locale)}
              </T>
            </Row>
          </Card>
          <ApproveSheet
            locale={locale}
            method={method === 'bank' ? 'card' : method}
            amount={total}
            url={pending.url}
            checking={checking}
            note={note}
            onApproved={checkApproved}
            onCancel={() => {
              setPending(null);
              setNote('');
            }}
          />
        </>
      ) : null}
      {askPin ? (
        <PinSheet
          locale={locale}
          busy={busy}
          error={error}
          onSubmit={start}
          onClose={() => setAskPin(false)}
        />
      ) : null}
    </Shell>
  );
}
