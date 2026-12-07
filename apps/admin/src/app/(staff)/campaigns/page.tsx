'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type Campaign = {
  id: string;
  name: string;
  kind: string;
  status: string;
  sendAt: string | null;
  segment: string | null;
  sent: number;
  failed: number;
  queued: number;
};

type Segment = { id: string; name: string };

export default function CampaignsPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('support.write') ?? false;
  const [rows, setRows] = useState<Campaign[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('MESSAGE');
  const [segmentId, setSegmentId] = useState('');
  const [body, setBody] = useState('');
  const [sendAt, setSendAt] = useState('');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    if (canWrite) {
      await call('/notify/run', { method: 'POST' });
    }
    const [campaigns, listed] = await Promise.all([call('/notify/campaigns'), call('/ops/segments')]);
    const campaignBody: unknown = await campaigns.json().catch(() => null);
    const segmentBody: unknown = await listed.json().catch(() => null);
    if (!campaigns.ok || !Array.isArray(campaignBody)) {
      setError(messageFrom(locale, campaignBody));
      return;
    }
    setError('');
    setRows(campaignBody as Campaign[]);
    setSegments(Array.isArray(segmentBody) ? (segmentBody as Segment[]) : []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(): Promise<void> {
    const response = await call('/notify/campaigns', {
      method: 'POST',
      body: JSON.stringify({
        name,
        kind,
        body,
        ...(kind === 'MESSAGE' && segmentId ? { segmentId } : {}),
        ...(sendAt ? { sendAt } : {}),
      }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, payload));
      return;
    }
    setName('');
    setBody('');
    setSendAt('');
    await load();
  }

  return (
    <Stack>
      <PageHeader title={t('admin.nav.campaigns')} lead={t('admin.ops.campaignLead')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {rows.map((row) => (
        <Panel key={row.id} title={row.name}>
          <p className="text-sm text-[#64748B]">
            {row.kind} · {row.status}
            {row.segment ? ` · ${row.segment}` : ''}
          </p>
          <p className="text-sm">
            {t('admin.ops.sent')} {row.sent} · {t('admin.ops.failed')} {row.failed} · {t('admin.ops.queued')} {row.queued}
          </p>
        </Panel>
      ))}
      {rows.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
      {canWrite ? (
        <div className="grid max-w-md gap-2">
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.nav.campaigns')} />
          <select className={box} value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="MESSAGE">{t('admin.ops.messageKind')}</option>
            <option value="WINBACK">{t('admin.ops.winback')}</option>
            <option value="REFERRAL">{t('admin.ops.referralPromo')}</option>
          </select>
          {kind === 'MESSAGE' ? (
            <select className={box} value={segmentId} onChange={(event) => setSegmentId(event.target.value)}>
              <option value="">{t('admin.ops.segment')}</option>
              {segments.map((segment) => (
                <option key={segment.id} value={segment.id}>{segment.name}</option>
              ))}
            </select>
          ) : null}
          <textarea className={`${box} h-24 py-2`} value={body} onChange={(event) => setBody(event.target.value)} placeholder={t('admin.ops.notice')} />
          <input className={box} type="datetime-local" value={sendAt} onChange={(event) => setSendAt(event.target.value)} aria-label={t('admin.ops.when')} />
          <Button type="button" disabled={name.trim().length === 0 || body.trim().length === 0} onClick={() => void save()}>{t('admin.ops.save')}</Button>
          <Button type="button" variant="outline" onClick={() => void load()}>{t('admin.ops.due')}</Button>
        </div>
      ) : null}
    </Stack>
  );
}
