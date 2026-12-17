'use client';

import { Badge, DataTable, Notice } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel } from '@/components/screen';
import { useLoad, useWords } from '@/lib/page';

type Referral = { id: string; code: string; referrer: string; friend: string; joinedAt: string; rewardedAt: string | null };

export default function ReferralsPage() {
  const { w, dayWord } = useWords();
  const { data, error } = useLoad<Referral[]>('/rewards/referrals');
  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions/referrals" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Panel title={w('ops.promo.friends')}>
        <DataTable
          rows={data ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          columns={[
            { key: 'friend', label: w('ops.promo.friend'), cell: (row) => <span className="font-semibold">{row.friend}</span> },
            { key: 'referrer', label: w('ops.promo.referrer'), cell: (row) => row.referrer },
            { key: 'code', label: w('ops.promo.code'), cell: (row) => <span dir="ltr" className="text-[#4A5A52]">{row.code}</span> },
            { key: 'joined', label: w('ops.promo.joined'), cell: (row) => dayWord(row.joinedAt) },
            { key: 'rewarded', label: w('ops.promo.rewarded'), cell: (row) => <Badge tone={row.rewardedAt ? 'success' : 'neutral'}>{row.rewardedAt ? dayWord(row.rewardedAt) : w('ops.promo.notYet')}</Badge> },
          ]}
        />
      </Panel>
    </div>
  );
}
