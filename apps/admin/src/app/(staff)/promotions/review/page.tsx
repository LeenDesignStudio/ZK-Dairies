'use client';

import type { MessageKey } from '@zk/i18n';
import Link from 'next/link';
import { DataTable, Notice, buttons } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel, StatCard } from '@/components/screen';
import { reasonText } from '@/lib/flags';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Held = { id: string; customerId: string; customer: string; kind: string; amount: number; reason: string; createdAt: string };
type Summary = { held: { count: number; amount: number; releasedThisWeek: number; rejectedThisWeek: number } };

export default function RewardReviewPage() {
  const words = useWords();
  const { w, money, number, dayWord } = words;
  const canWrite = useCan('billing.write');
  const rows = useLoad<Held[]>('/rewards/reviews');
  const summary = useLoad<Summary>('/rewards/summary');
  const { busy, error, act } = useAct();
  const held = summary.data?.held;
  const decide = async (id: string, decision: 'approve' | 'reject') => {
    if (await act('POST', `/rewards/reviews/${id}`, { decision })) {
      await Promise.all([rows.reload(), summary.reload()]);
    }
  };
  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions/review" />
      {rows.error || error ? <Notice tone="danger">{rows.error || error}</Notice> : null}
      {held ? (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={w('ops.promo.held')} value={number(held.count)} />
          <StatCard label={w('ops.promo.heldValue')} value={money(held.amount)} />
          <StatCard label={w('ops.promo.released')} value={number(held.releasedThisWeek)} />
          <StatCard label={w('ops.promo.rejectedWeek')} value={number(held.rejectedThisWeek)} />
        </div>
      ) : null}
      <Panel title={w('ops.promo.held')}>
        <DataTable
          rows={rows.data ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.promo.heldNone')}
          columns={[
            { key: 'customer', label: w('ops.customer'), cell: (row) => <Link href={`/customers/${row.customerId}`} className="font-semibold hover:underline">{row.customer}</Link> },
            { key: 'reward', label: w('ops.promo.reward'), cell: (row) => `${w(`ops.promo.kind.${row.kind}` as MessageKey)} · ${money(row.amount)}` },
            { key: 'why', label: w('ops.promo.why'), cell: (row) => reasonText(row.reason, words) },
            { key: 'held', label: w('ops.promo.heldOn'), cell: (row) => <span className="text-[#4A5A52]">{dayWord(row.createdAt)}</span> },
            {
              key: 'action',
              label: '',
              end: true,
              cell: (row) =>
                canWrite ? (
                  <span className="flex justify-end gap-4">
                    <button type="button" className={buttons.link} disabled={busy} onClick={() => void decide(row.id, 'approve')}>{w('ops.promo.release')}</button>
                    <button type="button" className={buttons.dangerLink} disabled={busy} onClick={() => void decide(row.id, 'reject')}>{w('ops.reject')}</button>
                  </span>
                ) : null,
            },
          ]}
        />
      </Panel>
    </div>
  );
}
