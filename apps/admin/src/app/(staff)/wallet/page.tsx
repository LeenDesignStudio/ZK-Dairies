'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Facts, Notice, TextField, buttons } from '@/components/kit';
import { PageHeader, Panel, StatCard, panel } from '@/components/screen';
import { WalletRequest } from '@/components/wallet-request';
import { reasonText } from '@/lib/flags';
import { entryBy, entryText, methodName, type LedgerLine } from '@/lib/ledger';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Approval = { id: string; kind: string; walletId: string; customer: string; amount: number; reason: string; requestedBy: string; role: string; at: string; mine: boolean };
type Console = {
  balance: number;
  topUps: { total: number; methods: { method: string; amount: number }[] };
  belowMinimum: number;
  autoPaused: number;
  approvals: Approval[];
  flagged: { id: string; customer: string; reason: string; at: string }[];
  activity: (LedgerLine & { customer: string })[];
};
type Choice = { row: Approval; decision: 'approve' | 'reject' };

export default function WalletConsolePage() {
  const words = useWords();
  const { w, money, number, signed } = words;
  const canWrite = useCan('billing.write');
  const { data, error, reload } = useLoad<Console>('/ops/wallet-console');
  const [asking, setAsking] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [note, setNote] = useState('');
  const split = data?.topUps.methods.map((row) => `${methodName(row.method, words)} ${Math.round((row.amount / Math.max(1, data.topUps.total)) * 100)}%`).join(' · ');

  return (
    <div className="space-y-5">
      <PageHeader title={w('ops.wallet.title')} lead={w('ops.wallet.lead')}>
        <Link href="/wallet/reconciliation" className={buttons.secondary}>{w('ops.wallet.reconcile')}</Link>
        {canWrite ? <button type="button" className={buttons.primary} onClick={() => setAsking(true)}>{w('ops.wallet.new')}</button> : null}
      </PageHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {data ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={w('ops.wallet.total')} value={money(data.balance)} />
            <StatCard label={w('ops.wallet.topups')} value={money(data.topUps.total)} detail={split} />
            <StatCard label={w('ops.wallet.below')} value={number(data.belowMinimum)} detail={w('ops.wallet.belowLead')} />
            <StatCard label={w('ops.wallet.paused')} value={number(data.autoPaused)} detail={w('ops.wallet.pausedLead')} />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
            <section className={`${panel} space-y-3`}>
              <h2 className="flex items-center justify-between text-base font-semibold text-[#0E2218]">
                {w('ops.wallet.waiting')}
                <Badge tone={data.approvals.length > 0 ? 'warning' : 'neutral'}>{data.approvals.length}</Badge>
              </h2>
              {data.approvals.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('ops.wallet.waitingNone')}</p> : null}
              {data.approvals.map((row) => (
                <article key={row.id} className="space-y-1.5 rounded-xl border border-[#E2E9E5] p-3.5 text-sm">
                  <p className="flex justify-between gap-3 font-semibold text-[#0E2218]">
                    <span>{w(row.kind === 'REFUND' ? 'ops.entry.REFUND' : 'ops.entry.ADJUSTMENT')} · {row.customer}</span>
                    <span className="whitespace-nowrap">{row.kind === 'REFUND' ? money(row.amount) : signed(row.amount)}</span>
                  </p>
                  <p>{row.reason}</p>
                  <p className="text-[#4A5A52]">{w('ops.wallet.requested', { name: row.requestedBy, role: row.role })}</p>
                  {row.mine ? <p className="text-xs text-[#7C3A06]">{w('ops.wallet.own')}</p> : null}
                  <div className="flex items-center gap-3 pt-1.5">
                    {canWrite ? (
                      <>
                        <button type="button" className={buttons.primary} disabled={row.mine} onClick={() => setChoice({ row, decision: 'approve' })}>{w('ops.approve')}</button>
                        <button type="button" className={buttons.secondary} disabled={row.mine} onClick={() => setChoice({ row, decision: 'reject' })}>{w('ops.reject')}</button>
                      </>
                    ) : null}
                    <Link href={`/wallet/${row.walletId}`} className={buttons.link}>{w('ops.wallet.ledger')}</Link>
                  </div>
                </article>
              ))}
              {data.flagged.map((row) => (
                <article key={row.id} className="rounded-xl bg-[#FEF3C7] p-3.5 text-sm text-[#7C3A06]">
                  <p className="font-semibold">{w('ops.wallet.flagged', { name: row.customer })}</p>
                  <p className="mt-1">{reasonText(row.reason, words)}</p>
                </article>
              ))}
              {data.flagged.length > 0 ? <Link href="/security" className={buttons.link}>{w('ops.wallet.review')}</Link> : null}
            </section>
            <Panel title={w('ops.wallet.activity')}>
              <DataTable
                rows={data.activity}
                rowKey={(row) => row.id}
                empty={w('ops.none')}
                columns={[
                  { key: 'time', label: w('ops.time'), cell: (row) => <span className="whitespace-nowrap text-[#4A5A52]">{words.when(row.at)}</span> },
                  { key: 'customer', label: w('ops.customer'), cell: (row) => <Link href={`/wallet/${row.walletId}`} className="font-semibold hover:underline">{row.customer}</Link> },
                  { key: 'type', label: w('ops.wallet.type'), cell: (row) => entryText(row, words) },
                  { key: 'amount', label: w('ops.amount'), end: true, cell: (row) => <span className={`font-semibold whitespace-nowrap ${row.amount > 0 ? 'text-[#14532D]' : ''}`} dir="ltr">{signed(row.amount)}</span> },
                  { key: 'by', label: w('ops.wallet.by'), cell: (row) => entryBy(row, words) },
                ]}
              />
            </Panel>
          </div>
        </>
      ) : null}
      {asking ? (
        <WalletRequest
          onClose={() => setAsking(false)}
          onSent={() => {
            setAsking(false);
            setNote(w('ops.wallet.sent'));
            void reload();
          }}
        />
      ) : null}
      {choice ? (
        <Decide
          choice={choice}
          onClose={() => setChoice(null)}
          onDone={() => {
            setChoice(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

function Decide({ choice: { row, decision }, onClose, onDone }: { choice: Choice; onClose: () => void; onDone: () => void }) {
  const { w, money, signed, when } = useWords();
  const { busy, error, act } = useAct();
  const [note, setNote] = useState('');
  const refund = row.kind === 'REFUND';
  const decide = async (answer: 'approve' | 'reject') => {
    if (await act('POST', `/ops/approvals/${row.id}`, { decision: answer, ...(note.trim() ? { note: note.trim() } : {}) })) {
      onDone();
    }
  };
  return (
    <Dialog
      title={w(refund ? 'ops.wallet.approveRefund' : 'ops.wallet.approveAdjustment')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={decision === 'reject' ? buttons.danger : buttons.dangerOutline} disabled={busy} onClick={() => void decide('reject')}>{w('ops.reject')}</button>
          <button type="button" className={buttons.primary} disabled={busy} onClick={() => void decide('approve')}>{w(refund ? 'ops.wallet.approveRefund' : 'ops.wallet.approveAdjustment')}</button>
        </>
      }
    >
      <Facts
        rows={[
          { label: w('ops.customer'), value: row.customer },
          { label: w('ops.amount'), value: refund ? money(row.amount) : signed(row.amount) },
          { label: w('ops.reason'), value: row.reason },
          { label: w('ops.wallet.requestedBy'), value: `${row.requestedBy} · ${row.role} · ${when(row.at)}` },
          ...(refund ? [{ label: w('ops.wallet.refundTo'), value: w('ops.wallet.wallet') }] : []),
        ]}
      />
      <Notice>{w('ops.wallet.own')}</Notice>
      <TextField label={w('ops.wallet.note')} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
