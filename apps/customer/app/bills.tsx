import { Badge, Card, Empty, Grow, Link, Row, Segmented, Txt, dark, font, white } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { FileText } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { loadBills, loadStatements, loadWallet } from '../src/client';
import { todayIso } from '../src/days';
import { openFile } from '../src/files';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';
import { monthText, shortDay } from '../src/words';

async function loadAll() {
  const [wallet, statements, bills] = await Promise.all([loadWallet(), loadStatements(), loadBills()]);
  return { wallet, statements, bills };
}

export default function BillsScreen() {
  const { locale, w } = useWords();
  const { data, error, offline } = useLoad('bills', loadAll);
  const [tab, setTab] = useState<'statements' | 'invoices' | null>(null);
  const { busy, error: failed, act } = useAct();
  const shown = tab ?? (data && data.statements.length === 0 && data.bills.length > 0 ? 'invoices' : 'statements');
  const download = (kind: 'invoice' | 'statement', id: string) => (offline || busy ? null : <Link label={w('cust.common.download')} onPress={() => act(() => openFile(kind, id))} />);
  const days = data?.wallet.daysLeft ?? null;
  return (
    <Screen tab="account" title={w('cust.bills.title')} error={error} loading={!data} offline={offline}>
      {data ? (
        <>
          <View style={{ borderRadius: 18, padding: 18, gap: 6, backgroundColor: dark }}>
            <Txt v="small" color="#C5DDCF">{w('cust.bills.current')}</Txt>
            <Text style={{ fontFamily: font.display, fontSize: 28, color: white, textAlign: locale === 'ur' ? 'right' : 'left' }}>{formatRupees(data.wallet.balance)}</Text>
            {days === null ? null : <Txt v="small" color="#C5DDCF">{days === 1 ? w('cust.home.day') : w('cust.home.days', { count: days })}</Txt>}
          </View>
          <Segmented
            options={[
              { value: 'statements', label: w('cust.bills.statements') },
              { value: 'invoices', label: w('cust.bills.invoices') },
            ]}
            value={shown}
            onChange={setTab}
          />
          <Fault text={failed} />
          {shown === 'statements' && data.statements.length === 0 ? <Empty icon={FileText} title={w('cust.bills.none')} /> : null}
          {shown === 'invoices' && data.bills.length === 0 ? <Empty icon={FileText} title={w('cust.bills.noInvoices')} /> : null}
          {shown === 'statements'
            ? data.statements.map((row) => (
                <Card key={row.month}>
                  <Row>
                    <Grow>
                      <Txt v="strong">{monthText(locale, row.month)}</Txt>
                    </Grow>
                    {row.current ? <Badge label={w('cust.bills.progress')} /> : null}
                    {download('statement', row.month)}
                  </Row>
                  {row.current ? <Txt v="small">{w('cust.bills.soFar', { from: shortDay(locale, row.from), to: shortDay(locale, todayIso()) })}</Txt> : null}
                  <Txt v="small">{w('cust.bills.summary', { count: row.deliveries, amount: formatRupees(row.charged) })}</Txt>
                </Card>
              ))
            : data.bills.map((row) => (
                <Card key={row.id}>
                  <Row>
                    <Grow>
                      <Txt v="strong">{`INV-${String(row.number).padStart(4, '0')}`}</Txt>
                    </Grow>
                    {row.kind === 'INVOICE' ? <Badge tone={row.status === 'PAID' ? 'success' : 'warning'} label={w(row.status === 'PAID' ? 'cust.bills.paid' : 'cust.bills.due')} /> : null}
                    {download('invoice', row.id)}
                  </Row>
                  <Txt v="small">{`${shortDay(locale, row.from)} – ${shortDay(locale, row.to)} · ${formatRupees(row.total)}`}</Txt>
                </Card>
              ))}
        </>
      ) : null}
    </Screen>
  );
}
