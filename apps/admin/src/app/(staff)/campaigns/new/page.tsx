'use client';

import { useRouter } from 'next/navigation';
import { CampaignFields, CampaignHeader, sendLabel, useCampaignDraft } from '@/components/campaign-form';
import { Facts, buttons } from '@/components/kit';
import { Panel } from '@/components/screen';
import { useWords } from '@/lib/page';

export default function NewCampaignPage() {
  const words = useWords();
  const { w, number } = words;
  const router = useRouter();
  const draft = useCampaignDraft(null, () => router.push('/campaigns'));
  const reach = draft.reach;
  return (
    <div className="space-y-5">
      <CampaignHeader active="/campaigns/new">
        <button type="button" className={buttons.secondary} disabled={draft.busy || !draft.ready} onClick={() => void draft.save(true)}>{w('ops.camp.draft')}</button>
        <button type="button" className={buttons.primary} disabled={draft.busy || !draft.ready || !draft.audience} onClick={() => void draft.save(false)}>{sendLabel(draft, words)}</button>
      </CampaignHeader>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title={w('ops.camp.campaign')}>
          <CampaignFields draft={draft} />
        </Panel>
        <Panel title={w('ops.camp.reach')}>
          <Facts
            rows={[
              { label: w('ops.camp.reach.push'), value: reach ? number(reach.push) : '—' },
              { label: w('ops.camp.reach.sms'), value: reach ? number(reach.sms) : '—' },
              { label: w('ops.camp.reach.whatsapp'), value: reach ? number(reach.whatsapp) : '—' },
              { label: w('ops.camp.reach.none'), value: reach ? number(reach.none) : '—' },
              { label: w('ops.camp.reach.total'), value: reach ? number(reach.total) : '—' },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
