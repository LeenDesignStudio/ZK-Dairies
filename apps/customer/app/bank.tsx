import { Banner, Btn, Card, IconTile, Input, KeyValue, Photo, Txt } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Copy, Info, TriangleAlert, Upload } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { loadHome, loadWallet, rupeesToPaisa, startBank } from '../src/client';
import { pickPhoto, type Picked } from '../src/files';
import { Approve, Fault, Screen, Section, useAct, useLoad, useWords } from '../src/ui';

async function loadAll() {
  const [home, wallet] = await Promise.all([loadHome(), loadWallet()]);
  return { pinSet: home.pinSet, bank: wallet.bank };
}

export default function BankScreen() {
  const { w } = useWords();
  const router = useRouter();
  const params = useLocalSearchParams<{ amount?: string; code?: string }>();
  const { data, error, offline } = useLoad('bank', loadAll);
  const [rupees, setRupees] = useState(params.amount ?? '');
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<Picked | null>(null);
  const [copied, setCopied] = useState(false);
  const [approving, setApproving] = useState(false);
  const [sent, setSent] = useState(false);
  const pick = useAct();
  const send = useAct();
  const paisa = rupeesToPaisa(rupees);
  const bank = data?.bank ?? null;

  if (sent) {
    return (
      <Screen plain title={w('cust.bank.title')} onBack={() => router.replace('/wallet')} footer={<Btn label={w('cust.common.done')} onPress={() => router.replace('/wallet')} />}>
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48 }}>
          <IconTile icon={Check} tone="success" size={72} round solid />
          <Txt v="h1" center>{w('cust.bank.sent')}</Txt>
          <Txt v="lead" center>{w('cust.bank.sentLead', { amount: formatRupees(paisa ?? 0) })}</Txt>
        </View>
      </Screen>
    );
  }
  if (!data) {
    return <Screen title={w('cust.bank.title')} error={error} loading>{null}</Screen>;
  }
  if (!bank) {
    return (
      <Screen title={w('cust.bank.title')} offline={offline}>
        <Banner icon={TriangleAlert} tone="warning" text={w('cust.bank.missing')} />
      </Screen>
    );
  }
  return (
    <Screen
      title={w('cust.bank.title')}
      offline={offline}
      footer={<Btn label={w('cust.bank.submit')} disabled={paisa === null || reference.trim().length < 3 || !proof || offline !== null} onPress={() => setApproving(true)} />}
    >
      <Section>{w('cust.bank.to')}</Section>
      <Card>
        {bank.title ? <KeyValue label={w('cust.bank.account')} value={bank.title} /> : null}
        <KeyValue label={w('cust.bank.name')} value={bank.name} />
        <KeyValue label={w('cust.bank.iban')} value={bank.iban} />
        <Btn
          small
          kind="soft"
          icon={copied ? Check : Copy}
          label={w(copied ? 'cust.bank.copied' : 'cust.bank.copy')}
          onPress={() => void Clipboard.setStringAsync([bank.title, bank.name, bank.iban].filter(Boolean).join('\n')).then(() => setCopied(true))}
        />
      </Card>
      <Input label={w('cust.bank.amount')} value={rupees} onChangeText={setRupees} keyboard="decimal-pad" />
      <Input label={w('cust.bank.reference')} value={reference} onChangeText={setReference} maxLength={60} />
      <Section>{w('cust.bank.proof')}</Section>
      {proof ? <Photo uri={proof.uri} label={w('cust.bank.attached')} height={180} /> : null}
      <Btn kind="secondary" icon={Upload} label={w(proof ? 'cust.bank.attached' : 'cust.bank.upload')} disabled={pick.busy} onPress={() => pick.act(async () => setProof((await pickPhoto()) ?? proof))} />
      <Txt v="caption" center>{w('cust.bank.types')}</Txt>
      <Fault text={pick.error} />
      <Banner icon={Info} text={w('cust.bank.check')} />
      <Approve
        open={approving}
        onClose={() => setApproving(false)}
        pinSet={data.pinSet}
        busy={send.busy}
        error={send.error}
        onPin={(pin) =>
          send.act(async () => {
            if (paisa === null || !proof) {
              return;
            }
            await startBank({ amount: paisa, pin, proofBase64: proof.base64, contentType: proof.contentType, reference: reference.trim(), ...(params.code ? { code: params.code } : {}) });
            setApproving(false);
            setSent(true);
          })
        }
      />
    </Screen>
  );
}
