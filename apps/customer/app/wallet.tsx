import { formatPaisa } from '@zk/shared';
import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { createElement, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { deviceConfirmed } from '../src/biometric';
import { authed, loadHome, rupeesToPaisa, setAutoTopUp, startBank, startTopUp, statementText, type Home } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { useLocale } from '../src/locale';
import { readDevicePin } from '../src/pin';

type Proof = { base64: string; type: string };

export default function WalletScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [home, setHome] = useState<Home | null>(null);
  const [amount, setAmount] = useState('');
  const [pin, setPin] = useState('');
  const [proof, setProof] = useState<Proof | null>(null);
  const [statement, setStatement] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void authed(loadHome)
      .then((next) => {
        if (active) {
          setHome(next);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const secret = async (): Promise<string> => {
    const ok = await deviceConfirmed(t(locale, 'app.confirmPay'));
    if (!ok) {
      return pin;
    }
    return (await readDevicePin()) ?? pin;
  };

  const topUp = (gateway: 'jazzcash' | 'easypaisa' | 'card') => {
    const paisa = rupeesToPaisa(amount);
    if (!token || paisa === null) {
      setError(t(locale, 'app.amountLead'));
      return;
    }
    setError('');
    void secret()
      .then((code) => authed((access) => startTopUp(access, gateway, paisa, code)))
      .then((url) => Linking.openURL(url))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const bank = () => {
    const paisa = rupeesToPaisa(amount);
    if (!token || paisa === null || !proof) {
      setError(t(locale, 'app.proof'));
      return;
    }
    setError('');
    void secret()
      .then((code) => authed((access) => startBank(access, paisa, code, proof.base64, proof.type)))
      .then(() => setNotice(t(locale, 'app.bank')))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const remind = () => {
    const paisa = rupeesToPaisa(amount);
    if (!token || !home || (home.autoTopUp === false && paisa === null)) {
      setError(t(locale, 'app.amountLead'));
      return;
    }
    const next = !home.autoTopUp;
    setError('');
    void authed((access) => setAutoTopUp(access, next, next ? paisa : null))
      .then(() => setHome({ ...home, autoTopUp: next, autoTopUpAmount: next ? paisa : null }))
      .catch((caught: unknown) => setError(fault(caught)));
  };

  const download = () => {
    if (!token) {
      return;
    }
    setError('');
    void authed(statementText)
      .then((csv) => {
        if (!saveCsv(csv)) {
          setStatement(csv);
        }
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.wallet')}</Title>
      <Body>{home ? `${t(locale, 'app.balance')} ${formatPaisa(home.balance, locale)}` : t(locale, 'app.loading')}</Body>
      <Body>{t(locale, 'app.amountLead')}</Body>
      <Field label={t(locale, 'app.amount')} value={amount} onChangeText={setAmount} keyboard="decimal-pad" />
      <Field label={t(locale, 'app.pin')} value={pin} onChangeText={setPin} keyboard="number-pad" secure />
      <Button label="JazzCash" onPress={() => topUp('jazzcash')} />
      <Button label="Easypaisa" onPress={() => topUp('easypaisa')} />
      <Button label={t(locale, 'app.topUp')} onPress={() => topUp('card')} />
      {Platform.OS === 'web' ? <ProofPick onPick={setProof} /> : <Body>{t(locale, 'app.proof')}</Body>}
      <Button label={t(locale, 'app.bank')} onPress={bank} />
      <Button label={t(locale, 'app.autoTopUp')} onPress={remind} />
      <Body>{home?.autoTopUp ? t(locale, 'app.active') : t(locale, 'app.paused')}</Body>
      <Button label={t(locale, 'app.statement')} onPress={download} />
      {statement.length > 0 ? <Body>{statement}</Body> : null}
      {notice.length > 0 ? <Body>{notice}</Body> : null}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Back locale={locale} />
    </Page>
  );
}

function ProofPick({ onPick }: { onPick: (proof: Proof) => void }) {
  return createElement('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp,application/pdf',
    onChange: (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.files || input.files.length === 0) {
        return;
      }
      const file = input.files[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const base64 = text.includes(',') ? (text.split(',')[1] ?? '') : text;
        onPick({ base64, type: file.type });
      };
      reader.readAsDataURL(file);
    },
  });
}

function saveCsv(text: string): boolean {
  if (!('document' in globalThis) || !('URL' in globalThis)) {
    return false;
  }
  const scope = globalThis as unknown as {
    document: { createElement: (tag: string) => { href: string; download: string; click: () => void } };
    URL: { createObjectURL: (blob: Blob) => string; revokeObjectURL: (url: string) => void };
  };
  const blob = new Blob([text], { type: 'text/csv' });
  const url = scope.URL.createObjectURL(blob);
  const link = scope.document.createElement('a');
  link.href = url;
  link.download = 'statement.csv';
  link.click();
  scope.URL.revokeObjectURL(url);
  return true;
}
