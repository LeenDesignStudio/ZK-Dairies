'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CampaignHeader, CampaignQuickForm, type Campaign } from '@/components/campaign-form';
import { Badge, DataTable, Notice, buttons } from '@/components/kit';
import { Panel } from '@/components/screen';
import { useCan, useLoad, useWords } from '@/lib/page';

export default function CampaignsPage() {
  const { w, number, dayWord, when } = useWords();
  const canWrite = useCan('support.write');
  const { data, error, reload } = useLoad<Campaign[]>('/notify/campaigns');
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [round, setRound] = useState(0);
  const [note, setNote] = useState('');

  return (
    <div className="space-y-5">
      <CampaignHeader active="/campaigns">
        {canWrite ? <Link href="/campaigns/new" className={buttons.primary}>{w('ops.camp.tab.new')}</Link> : null}
      </CampaignHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className={`grid items-start gap-4 ${canWrite ? 'xl:grid-cols-[440px_minmax(0,1fr)]' : ''}`}>
        {canWrite ? (
          <CampaignQuickForm
            key={`${editing?.id ?? 'new'}-${round}`}
            start={editing}
            onSaved={(text) => {
              setEditing(null);
              setRound((value) => value + 1);
              setNote(text);
              void reload();
            }}
          />
        ) : null}
        <Panel title={w('ops.camp.recent')}>
          <DataTable
            rows={data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            selectedKey={editing?.id}
            columns={[
              {
                key: 'name',
                label: w('ops.camp.campaign'),
                cell: (row) => (
                  <>
                    <span className="block font-semibold">{row.name}</span>
                    <Badge tone={row.status === 'SENT' ? 'neutral' : row.status === 'SCHEDULED' ? 'brand' : 'warning'}>
                      {row.status === 'DRAFT' ? w('ops.camp.status.DRAFT') : w(row.status === 'SENT' ? 'ops.camp.status.SENT' : 'ops.camp.status.SCHEDULED', { when: row.sendAt ? (row.status === 'SENT' ? dayWord(row.sendAt) : when(row.sendAt)) : '' })}
                    </Badge>
                  </>
                ),
              },
              { key: 'sent', label: w('ops.camp.sent'), end: true, cell: (row) => number(row.sent) },
              { key: 'read', label: w('ops.camp.read'), end: true, cell: (row) => (row.readable > 0 ? `${Math.round((row.read / row.readable) * 100)}%` : '—') },
              { key: 'result', label: w('ops.camp.result'), cell: (row) => (row.result > 0 ? w(`ops.camp.result.${row.kind}`, { count: number(row.result) }) : '—') },
              ...(canWrite
                ? [{ key: 'edit', label: '', end: true, cell: (row: Campaign) => (row.status === 'SENT' ? null : <button type="button" className={buttons.link} onClick={() => setEditing(row)}>{w('ops.camp.edit')}</button>) }]
                : []),
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
