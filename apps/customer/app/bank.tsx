import { t } from '@zk/i18n';
import {
  AppBar,
  Btn,
  Card,
  color,
  Icon,
  Input,
  Notice,
  Row,
  Shell,
  Spacer,
  T,
} from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { createElement, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { deviceConfirmed } from '../src/biometric';
import { authed, startBank } from '../src/client';
import { fault } from '../src/gate';
import { useLocale } from '../src/locale';
import { readDevicePin } from '../src/pin';
import { PinSheet } from '../src/pieces';

type Proof = { base64: string; type: string; name: string };
const MAX_BYTES = 5 * 1024 * 1024;

// The company account is configured per deployment; until it is, customers are sent to support.
const BANK = {
  title: process.env.EXPO_PUBLIC_BANK_TITLE ?? 'ZK Premier Dairies',
  bank: process.env.EXPO_PUBLIC_BANK_NAME ?? '',
  iban: process.env.EXPO_PUBLIC_BANK_IBAN ?? '',
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Row>
      <T size={14} tint="muted">
        {label}
      </T>
      <Spacer />
      <T f="semibold" size={14}>
        {value}
      </T>
    </Row>
  );
}

function ProofDrop({
  label,
  note,
  onPick,
}: {
  label: string;
  note: string;
  onPick: (proof: Proof) => void;
}) {
  // A hidden file input under the drop zone; on the web this opens the file picker.
  const input = createElement('input', {
    type: 'file',
    accept: 'image/jpeg,image/png',
    style: { position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' },
    onChange: (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || !target.files || target.files.length === 0) {
        return;
      }
      const file = target.files[0];
      if (!file || file.size > MAX_BYTES) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        onPick({
          base64: text.includes(',') ? (text.split(',')[1] ?? '') : text,
          type: file.type,
          name: file.name,
        });
      };
      reader.readAsDataURL(file);
    },
  });
  return (
    <View
      style={{
        height: 140,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#7FC59A',
        backgroundColor: '#F5FAF7',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}
    >
      <Icon name="camera" size={28} tint="brand" />
      <T f="semibold" size={14} tint="brand">
        {label}
      </T>
      <T size={12} tint="muted">
        {note}
      </T>
      {input}
    </View>
  );
}

// App 15 · Bank transfer
export default function BankScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ amount?: string; code?: string }>();
  const start = Number(params.amount ?? '');
  const [amount, setAmount] = useState(
    Number.isFinite(start) && start > 0 ? String(start / 100) : '',
  );
  const [proof, setProof] = useState<Proof | null>(null);
  const [copied, setCopied] = useState(false);
  const [askPin, setAskPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const paisa = Math.round(Number(amount.replace(/[^\d.]/g, '')) * 100);
  const ready = paisa >= 10_000 && proof !== null;
  const configured = BANK.bank.length > 0 && BANK.iban.length > 0;

  const copy = () => {
    const text = `${BANK.title}\n${BANK.bank}\n${BANK.iban}`;
    const clip = (
      globalThis as { navigator?: { clipboard?: { writeText: (value: string) => Promise<void> } } }
    ).navigator?.clipboard;
    if (clip) {
      void clip.writeText(text).then(() => setCopied(true));
    }
  };

  const send = (pin: string) => {
    if (!proof) {
      return;
    }
    setBusy(true);
    setError('');
    const code = params.code && params.code.length >= 3 ? params.code : undefined;
    void authed((token) => startBank(token, paisa, pin, proof.base64, proof.type, code))
      .then(() => {
        setAskPin(false);
        setDone(true);
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const submit = () => {
    void deviceConfirmed(t(locale, 'app.confirmPay')).then(async (ok) => {
      const saved = ok ? await readDevicePin() : null;
      if (saved) {
        send(saved);
        return;
      }
      setAskPin(true);
    });
  };

  return (
    <Shell
      locale={locale}
      bar={
        <AppBar
          title={t(locale, 'cx.bank.title')}
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
        />
      }
    >
      <Card>
        <T f="semibold" size={12} tint="muted">
          {t(locale, 'cx.bank.to')}
        </T>
        <DetailRow label={t(locale, 'cx.bank.accountTitle')} value={BANK.title} />
        {configured ? (
          <>
            <DetailRow label={t(locale, 'cx.bank.bank')} value={BANK.bank} />
            <DetailRow label={t(locale, 'cx.bank.iban')} value={BANK.iban} />
            {Platform.OS === 'web' ? (
              <Btn
                label={copied ? t(locale, 'cx.bank.copied') : t(locale, 'cx.bank.copy')}
                icon="doc"
                kind="soft"
                height={40}
                onPress={copy}
              />
            ) : null}
          </>
        ) : (
          <T size={13} tint="muted">
            {t(locale, 'cx.bank.askSupport')}
          </T>
        )}
      </Card>
      <Input
        label={t(locale, 'cx.bank.sent')}
        value={amount}
        onChangeText={setAmount}
        keyboard="number-pad"
      />
      <View style={{ gap: 6 }}>
        <T f="semibold" size={12} tint="label">
          {t(locale, 'cx.bank.shot')}
        </T>
        {Platform.OS === 'web' ? (
          <ProofDrop
            label={proof ? t(locale, 'cx.bank.picked') : t(locale, 'cx.bank.upload')}
            note={proof ? proof.name : t(locale, 'cx.bank.uploadNote')}
            onPick={setProof}
          />
        ) : (
          <Pressable onPress={() => router.push('/support')}>
            <Notice tone="warning">
              <T size={13}>{t(locale, 'cx.bank.uploadApp')}</T>
            </Notice>
          </Pressable>
        )}
      </View>
      <Spacer />
      {done ? (
        <Notice>
          <T size={13} tint="dark" lh={1.4}>
            {t(locale, 'cx.bank.done')}
          </T>
        </Notice>
      ) : (
        <View
          style={{
            backgroundColor: color.soft,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        >
          <T size={13} tint="dark" lh={1.4}>
            {t(locale, 'cx.bank.note')}
          </T>
        </View>
      )}
      {error.length > 0 && !askPin ? (
        <T size={13} tint="danger">
          {error}
        </T>
      ) : null}
      {done ? (
        <Btn label={t(locale, 'cx.topDone.done')} onPress={() => router.replace('/wallet')} />
      ) : (
        <Btn label={t(locale, 'cx.bank.submit')} disabled={!ready || busy} onPress={submit} />
      )}
      {askPin ? (
        <PinSheet
          locale={locale}
          busy={busy}
          error={error}
          onSubmit={send}
          onClose={() => setAskPin(false)}
        />
      ) : null}
    </Shell>
  );
}
