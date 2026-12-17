import { t } from '@zk/i18n';
import { Banner, Btn, Card, IconTile, KeyValue, Txt } from '@zk/mobile-ui';
import { Redirect, useRouter, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import { lastReceipt } from '../src/cash';
import { Page, SyncPill } from '../src/frame';
import { useLocale } from '../src/locale';
import { clock, money, say } from '../src/text';

export default function ReceivedScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const receipt = lastReceipt();
  if (!receipt) {
    return <Redirect href={'/cash' as Href} />;
  }
  const wallet = receipt.kind === 'WALLET';
  const whatsapp = receipt.sent.includes('WHATSAPP');
  const push = receipt.sent.includes('PUSH');
  const sent = whatsapp && push ? 'run.got.both' : whatsapp ? 'run.got.whatsapp' : push ? 'run.got.push' : 'run.got.notSent';
  return (
    <Page
      tab="cash"
      back
      title={t(locale, 'run.got.title')}
      right={<SyncPill />}
      footer={<Btn label={t(locale, 'run.got.next')} onPress={() => router.dismissTo('/route' as Href)} />}
    >
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
        <IconTile icon={Check} tone="success" size={56} round solid />
        <Txt v="h1" center>{say(locale, wallet ? 'run.got.added' : 'run.got.received', { amount: money(locale, receipt.amount) })}</Txt>
        <Txt v="lead" center>{say(locale, wallet ? 'run.got.toWallet' : 'run.got.forBill', { name: receipt.name })}</Txt>
      </View>
      <Card style={{ gap: 12 }}>
        {receipt.receipt.length > 0 ? <KeyValue label={t(locale, 'run.got.receipt')} value={receipt.receipt} /> : null}
        <KeyValue label={t(locale, 'run.got.at')} value={clock(locale, receipt.at)} />
        {receipt.balance === null ? null : <KeyValue label={t(locale, 'run.got.balance')} value={money(locale, receipt.balance)} />}
        {receipt.saved ? null : <KeyValue label={t(locale, 'run.got.sent')} value={t(locale, sent)} />}
      </Card>
      {receipt.saved ? <Banner tone="warning" text={t(locale, 'run.got.saved')} /> : null}
      <Banner text={t(locale, 'run.got.lead')} />
    </Page>
  );
}
