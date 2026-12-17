'use client';

import { MessageCircle, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Badge, DataTable, Notice, buttons } from '@/components/kit';
import { PageHeader, Panel, StatCard } from '@/components/screen';
import { WalletRequest } from '@/components/wallet-request';
import { eventDetail, statusName, statusTone, type Customer360 } from '@/lib/customer';
import { useCan, useLoad, useWords } from '@/lib/page';

export default function Customer360Page() {
  const { id } = useParams<{ id: string }>();
  const words = useWords();
  const { w, money, number, day, when } = words;
  const canPay = useCan('billing.write');
  const { data, error } = useLoad<Customer360>(`/ops/customers/${id}`);
  const [adjusting, setAdjusting] = useState(false);
  const [note, setNote] = useState('');
  const lead = data ? [data.phone, data.zone, w('ops.cust.since', { date: `${day(data.since)} ${data.since.slice(0, 4)}` })].filter(Boolean).join(' · ') : undefined;
  return (
    <div className="space-y-5">
      <PageHeader title={data?.name ?? w('ops.customer')} lead={lead}>
        <Link href={`/customers/${id}`} className={buttons.secondary}>{w('ops.cust.profile')}</Link>
        {data?.conversationId ? (
          <Link href={`/support?conversation=${data.conversationId}`} className={buttons.secondary}>
            <MessageCircle className="size-4" aria-hidden="true" />
            {w('ops.cust.thread')}
          </Link>
        ) : null}
        {canPay && data?.wallet ? (
          <button type="button" className={buttons.primary} onClick={() => setAdjusting(true)}>
            <Wallet className="size-4" aria-hidden="true" />
            {w('ops.cust.adjust')}
          </button>
        ) : null}
      </PageHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {data ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={w('ops.cust.walletAt')} value={data.wallet ? money(data.wallet.balance) : '—'} tone={data.wallet && data.wallet.balance > 0 ? 'green' : undefined} />
            <StatCard label={w('ops.cust.spend')} value={money(data.spend)} />
            <StatCard label={w('ops.cust.tab.deliveries')} value={number(data.delivered)} detail={w('ops.cust.missedCount', { count: data.missed })} />
            <StatCard label={w('ops.cust.rating')} value={data.rating === null ? '—' : data.rating.toFixed(1)} />
            <StatCard label={w('ops.cust.app')} value={data.app.active ? w('ops.active') : w('ops.off')} tone={data.app.active ? 'green' : undefined} detail={data.app.lastOpen ? w('ops.cust.lastOpen', { when: when(data.app.lastOpen) }) : w('ops.cust.appOff')} />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
            <Panel title={w('ops.cust.plans')}>
              <div className="space-y-3">
                {data.plans.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('ops.cust.noPlan')}</p> : null}
                {data.plans.map((plan) => (
                  <article key={plan.id} className="rounded-xl border border-[#E2E9E5] p-3.5">
                    <p className="flex items-center justify-between gap-3 text-sm font-semibold text-[#0E2218]">
                      <span>{plan.qty} × {plan.product} {plan.unit} · {w(plan.slot === 'EVENING' ? 'ops.fleet.slot.EVENING' : 'ops.fleet.slot.MORNING')}</span>
                      <Badge tone={statusTone(plan.status)}>{statusName(plan.status, words)}</Badge>
                    </p>
                    <p className="mt-1.5 text-xs text-[#4A5A52]">{plan.label} · {plan.place}</p>
                  </article>
                ))}
              </div>
            </Panel>
            <Panel title={w('ops.cust.timeline')}>
              <DataTable
                rows={data.timeline}
                rowKey={(row) => `${row.kind}-${row.at}-${row.amount ?? ''}-${row.number ?? ''}`}
                empty={w('ops.none')}
                columns={[
                  { key: 'when', label: w('ops.cust.when'), cell: (row) => <span className="font-semibold whitespace-nowrap">{when(row.at)}</span> },
                  { key: 'event', label: w('ops.cust.event'), cell: (row) => <span className="whitespace-nowrap">{w(`ops.cust.e.${row.kind}`)}</span> },
                  { key: 'detail', label: w('ops.cust.detail'), cell: (row) => eventDetail(row, words) || '—' },
                ]}
              />
            </Panel>
          </div>
        </>
      ) : null}
      {adjusting && data?.wallet ? (
        <WalletRequest
          wallet={{ id: data.wallet.id, name: data.name, balance: data.wallet.balance }}
          onClose={() => setAdjusting(false)}
          onSent={() => {
            setAdjusting(false);
            setNote(w('ops.wallet.sent'));
          }}
        />
      ) : null}
    </div>
  );
}
