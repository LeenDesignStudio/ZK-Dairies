import { Btn, Card, IconTile, KeyValue, Link, Txt, success } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { useLocalSearchParams } from 'expo-router';
import { Check, Clock, FileText, X } from 'lucide-react-native';
import { View } from 'react-native';
import { loadTopUp } from '../../src/client';
import { openFile } from '../../src/files';
import { useGateway } from '../../src/movement';
import { Fault, Screen, useAct, useGo, useLoad, useWords } from '../../src/ui';
import { stamp } from '../../src/words';

export default function ReceiptScreen() {
  const { locale, w } = useWords();
  const go = useGo();
  const gateway = useGateway();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const { data, error, offline } = useLoad(`receipt-${id}`, () => loadTopUp(id));
  const { busy, error: failed, act } = useAct();
  if (!data) {
    return <Screen tab="wallet" title={w('cust.receipt.title')} error={error} loading>{null}</Screen>;
  }
  const paid = data.status === 'CONFIRMED';
  const pending = data.status === 'PENDING';
  return (
    <Screen tab="wallet" title={w('cust.receipt.title')} offline={offline}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
        <IconTile icon={paid ? Check : pending ? Clock : X} tone={paid ? 'success' : pending ? 'warning' : 'danger'} size={56} round solid />
        <Txt v="display" center>{formatRupees(data.amount)}</Txt>
        <Txt center>{w(paid ? 'cust.receipt.success' : pending ? 'cust.receipt.pending' : 'cust.receipt.failed')}</Txt>
      </View>
      <Card>
        <KeyValue label={w('cust.wait.method')} value={gateway(data.gateway)} />
        {data.reference ? <KeyValue label={w('cust.receipt.reference')} value={data.reference} /> : null}
        <KeyValue label={w('cust.receipt.date')} value={stamp(locale, data.at)} />
        {data.promo && data.promo.credit > 0 ? <KeyValue label={w('cust.receipt.promo')} tone={success} value={`${data.promo.code} · + ${formatRupees(data.promo.credit)}`} /> : null}
        {data.balanceAfter === null ? null : <KeyValue label={w('cust.receipt.after')} value={formatRupees(data.balanceAfter)} />}
      </Card>
      <Fault text={failed} />
      {paid ? <Btn kind="secondary" icon={FileText} label={w('cust.receipt.download')} disabled={busy || offline !== null} onPress={() => act(() => openFile('receipt', id))} /> : null}
      <View style={{ alignItems: 'center' }}>
        <Link label={w('cust.receipt.problem')} onPress={() => go('/support/new?about=BILLING')} />
      </View>
    </Screen>
  );
}
