'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { DataTable, Notice, buttons } from '@/components/kit';
import { PageHeader, Panel, StatCard } from '@/components/screen';
import { WalletRequest } from '@/components/wallet-request';
import { entryText, type LedgerLine } from '@/lib/ledger';
import { csvOf, saveFile, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

type Ledger = {
  id: string;
  name: string;
  balance: number;
  minimum: number;
  autoTopUp: { amount: number | null; below: number | null } | null;
  stats: { toppedUp: number; spent: number; credits: number };
  entries: (LedgerLine & { balance: number })[];
};

export default function WalletLedgerPage() {
  const { id } = useParams<{ id: string }>();
  const words = useWords();
  const { w, money, signed, when } = words;
  const { call } = useSession();
  const canWrite = useCan('billing.write');
  const { data, error, reload } = useLoad<Ledger>(`/ops/wallets/${id}/ledger`);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');

  const statement = async () => {
    const response = await call(`/ops/wallets/${id}/statement`);
    const body = (await response.json().catch(() => null)) as { csv?: string } | null;
    saveFile(`wallet-${id}.csv`, body?.csv ?? csvOf([]));
  };

  const auto = data?.autoTopUp;
  const lead = data
    ? [
        w('ops.ledger.lead', { balance: money(data.balance), minimum: money(data.minimum) }),
        auto?.amount && auto.below ? w('ops.ledger.auto', { amount: money(auto.amount), below: money(auto.below) }) : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <div className="space-y-5">
      <PageHeader title={data ? w('ops.ledger.title', { name: data.name }) : w('ops.wallet.title')} lead={lead}>
        <button type="button" className={buttons.secondary} disabled={!data} onClick={() => void statement()}>{w('ops.ledger.statement')}</button>
        {canWrite ? <button type="button" className={buttons.primary} disabled={!data} onClick={() => setAsking(true)}>{w('ops.ledger.adjust')}</button> : null}
      </PageHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {data ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={w('ops.ledger.balance')} value={money(data.balance)} />
            <StatCard label={w('ops.ledger.toppedUp')} value={money(data.stats.toppedUp)} />
            <StatCard label={w('ops.ledger.spent')} value={money(data.stats.spent)} />
            <StatCard label={w('ops.ledger.credits')} value={money(data.stats.credits)} />
          </div>
          <Panel title={w('ops.ledger.table')}>
            <DataTable
              rows={data.entries}
              rowKey={(row) => row.id}
              empty={w('ops.none')}
              columns={[
                { key: 'date', label: w('ops.date'), cell: (row) => <span className="whitespace-nowrap text-[#4A5A52]">{when(row.at)}</span> },
                { key: 'entry', label: w('ops.ledger.entry'), cell: (row) => `${entryText(row, words)}${row.kind === 'TOPUP_GATEWAY' ? ` (${w('ops.ledger.confirmed')})` : ''}` },
                { key: 'ref', label: w('ops.ledger.reference'), cell: (row) => <span dir="ltr" className="text-[#4A5A52]">{row.reference ?? '—'}</span> },
                { key: 'amount', label: w('ops.amount'), end: true, cell: (row) => <span dir="ltr" className={`font-semibold whitespace-nowrap ${row.amount > 0 ? 'text-[#14532D]' : ''}`}>{signed(row.amount)}</span> },
                { key: 'balance', label: w('ops.ledger.balance'), end: true, cell: (row) => money(row.balance).replace(/^PKR\s/, '') },
              ]}
            />
          </Panel>
        </>
      ) : null}
      {asking && data ? (
        <WalletRequest
          wallet={data}
          onClose={() => setAsking(false)}
          onSent={() => {
            setAsking(false);
            setNote(w('ops.wallet.sent'));
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
