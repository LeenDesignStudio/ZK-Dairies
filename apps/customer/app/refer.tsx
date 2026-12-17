import { Banner, Btn, Card, Grow, Input, Row, Txt, dark, font, white } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { BadgePercent, CircleCheck, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { checkPromo, claimReferral, loadReferral, type Promo } from '../src/client';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';

/** Used only to ask whether a code is valid. The real amount is checked again when topping up. */
const SAMPLE_TOP_UP = 100_000_000;

export default function ReferScreen() {
  const { w } = useWords();
  const router = useRouter();
  const { data, error, offline } = useLoad('referral', loadReferral);
  const [code, setCode] = useState('');
  const [friend, setFriend] = useState('');
  const [promo, setPromo] = useState<Promo | null>(null);
  const [linked, setLinked] = useState(false);
  const [copied, setCopied] = useState(false);
  const promoAct = useAct();
  const friendAct = useAct();
  const off = offline !== null;

  const share = async () => {
    const message = w('cust.refer.message', { code: data?.code ?? '' });
    try {
      await Share.share({ message });
    } catch {
      await Clipboard.setStringAsync(message);
      setCopied(true);
    }
  };

  return (
    <Screen tab="account" title={w('cust.refer.title')} error={error} loading={!data} offline={offline}>
      {data ? (
        <>
          <View style={{ borderRadius: 18, padding: 18, gap: 12, backgroundColor: dark }}>
            <Txt v="h2" color={white}>{data.reward > 0 ? w('cust.refer.give', { amount: formatRupees(data.reward) }) : w('cust.refer.giveOff')}</Txt>
            <Txt v="small" color="#C5DDCF">{w(data.reward > 0 ? 'cust.refer.lead' : 'cust.refer.leadOff')}</Txt>
            <Row style={{ backgroundColor: white, borderRadius: 12, padding: 6, paddingStart: 14 }}>
              <Grow>
                <Text style={{ fontFamily: font.bold, fontSize: 18, letterSpacing: 1 }}>{data.code}</Text>
              </Grow>
              <Btn small icon={Share2} label={w(copied ? 'cust.bank.copied' : 'cust.refer.share')} onPress={() => void share()} />
            </Row>
          </View>
          <Row style={{ alignItems: 'stretch' }} gap={8}>
            <Figure label={w('cust.refer.joined')} value={String(data.joined)} />
            <Figure label={w('cust.refer.earned')} value={formatRupees(data.earned)} />
            <Figure label={w('cust.refer.pending')} value={String(data.pending)} />
          </Row>
          <CodeRow
            title={w('cust.refer.have')}
            value={code}
            onChange={setCode}
            busy={promoAct.busy || off}
            onApply={() => promoAct.act(async () => setPromo(await checkPromo(code.trim(), SAMPLE_TOP_UP)))}
          />
          <Fault text={promoAct.error} />
          {promo ? (
            <>
              <Banner
                icon={BadgePercent}
                tone="success"
                text={`${promo.kind === 'PERCENT' ? w('cust.topup.percent', { code: promo.code, amount: promo.amount }) : w('cust.topup.fixed', { code: promo.code, amount: formatRupees(promo.amount) })}`}
              />
              <Btn label={w('cust.wallet.topUp')} onPress={() => router.push({ pathname: '/top-up', params: { code: promo.code } })} />
            </>
          ) : null}
          {linked ? (
            <Banner icon={CircleCheck} tone="success" text={w('cust.refer.linked')} />
          ) : (
            <CodeRow
              title={w('cust.refer.friend')}
              value={friend}
              onChange={setFriend}
              busy={friendAct.busy || off}
              onApply={() =>
                friendAct.act(async () => {
                  await claimReferral(friend.trim());
                  setLinked(true);
                })
              }
            />
          )}
          <Fault text={friendAct.error} />
        </>
      ) : null}
    </Screen>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flex: 1, padding: 12, gap: 4 }}>
      <Txt v="caption">{label}</Txt>
      <Txt v="h3">{value}</Txt>
    </Card>
  );
}

function CodeRow({ title, value, onChange, busy, onApply }: { title: string; value: string; onChange: (value: string) => void; busy: boolean; onApply: () => void }) {
  const { w } = useWords();
  return (
    <Row style={{ alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <Input label={title} value={value} onChangeText={(text) => onChange(text.toUpperCase())} maxLength={20} placeholder={w('cust.refer.code')} />
      </View>
      <Btn kind="secondary" label={w('cust.topup.apply')} disabled={busy || value.trim().length < 3} onPress={onApply} />
    </Row>
  );
}
