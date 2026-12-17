'use client';

import { useState, type ReactNode } from 'react';
import { Notice, SelectField, TextField, buttons, control, Labeled, LinkTabs } from '@/components/kit';
import { PageHeader, Panel } from '@/components/screen';
import { useAct, useLoad, useWords, type Words } from '@/lib/page';
import type { Segment } from '@/lib/segments';

export type Campaign = {
  id: string;
  name: string;
  kind: 'MESSAGE' | 'WINBACK' | 'REFERRAL';
  status: string;
  sendAt: string | null;
  segment: string | null;
  segmentId: string | null;
  body: string;
  channels: string[];
  templateName: string | null;
  sent: number;
  read: number;
  readable: number;
  result: number;
};
export type Reach = { push: number; sms: number; whatsapp: number; none: number; total: number };
type Template = { name: string; languages: string[]; body: string | null };
type Channel = 'BEST' | 'WHATSAPP' | 'PUSH' | 'SMS';

const GROUPS = ['WINBACK', 'REFERRAL'] as const;

export function CampaignHeader({ active, children }: { active: '/campaigns' | '/segments' | '/campaigns/new'; children?: ReactNode }) {
  const { w } = useWords();
  return (
    <>
      <PageHeader title={w('ops.camp.title')} lead={w('ops.camp.lead')}>{children}</PageHeader>
      <LinkTabs
        active={active}
        items={[
          { href: '/campaigns', label: w('ops.camp.tab.campaigns') },
          { href: '/segments', label: w('ops.camp.tab.segments') },
          { href: '/campaigns/new', label: w('ops.camp.tab.new') },
        ]}
      />
    </>
  );
}

function audienceOf(campaign: Campaign | null): string {
  if (!campaign) {
    return '';
  }
  return campaign.kind === 'MESSAGE' ? (campaign.segmentId ?? '') : campaign.kind;
}

function localParts(iso: string | null): { date: string; time: string } {
  if (!iso) {
    return { date: '', time: '10:00' };
  }
  // Pakistan is five hours ahead of UTC all year.
  const local = new Date(new Date(iso).getTime() + 5 * 3_600_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

export type CampaignDraft = ReturnType<typeof useCampaignDraft>;

/** Everything a campaign needs before it goes out, shared by the quick form and the full page. */
export function useCampaignDraft(start: Campaign | null, onSaved: (text: string) => void) {
  const { w } = useWords();
  const { busy, error, act } = useAct();
  const began = localParts(start?.sendAt ?? null);
  const [name, setName] = useState(start?.name ?? '');
  const [audience, setAudience] = useState(audienceOf(start));
  const [channel, setChannel] = useState<Channel>(start?.channels.length === 1 ? (start.channels[0] as Channel) : 'BEST');
  const [template, setTemplate] = useState(start?.templateName ?? '');
  const [body, setBody] = useState(start?.body ?? '');
  const [date, setDate] = useState(began.date);
  const [time, setTime] = useState(began.time);

  const kind = GROUPS.find((group) => group === audience) ?? 'MESSAGE';
  const query = new URLSearchParams({ kind, ...(kind === 'MESSAGE' ? { segmentId: audience } : {}), ...(channel === 'BEST' ? {} : { channels: channel }) });
  const reach = useLoad<Reach>(audience ? `/notify/reach?${query.toString()}` : null);
  const ready = name.trim() !== '' && body.trim() !== '';

  const save = async (draft: boolean) => {
    const saved = await act(start ? 'PATCH' : 'POST', start ? `/notify/campaigns/${start.id}` : '/notify/campaigns', {
      name: name.trim(),
      kind,
      body: body.trim(),
      ...(kind === 'MESSAGE' && audience ? { segmentId: audience } : {}),
      ...(date ? { sendAt: `${date}T${time || '10:00'}` } : {}),
      channels: channel === 'BEST' ? [] : [channel],
      ...(template ? { templateName: template } : {}),
      draft,
    });
    if (saved) {
      onSaved(w(draft ? 'ops.camp.saved' : date ? 'ops.camp.scheduled' : 'ops.camp.out'));
    }
  };
  return { name, setName, audience, setAudience, channel, setChannel, template, setTemplate, body, setBody, date, setDate, time, setTime, reach: audience ? reach.data : null, ready, busy, error, save };
}

/** "Schedule for 186 customers", or "Send to 186 customers" when no day is chosen. */
export function sendLabel(draft: CampaignDraft, { w, number }: Words): string {
  const count = draft.reach ? number(draft.reach.total - draft.reach.none) : '';
  return count === '' ? w('ops.camp.schedule') : w(draft.date ? 'ops.camp.scheduleFor' : 'ops.camp.sendNow', { count });
}

export function CampaignFields({ draft }: { draft: CampaignDraft }) {
  const { w, number } = useWords();
  const segments = useLoad<Segment[]>('/ops/segments');
  const templates = useLoad<Template[]>('/notify/templates');
  const groups = [
    { value: '', label: w('ops.camp.choose') },
    ...GROUPS.map((group) => ({ value: group as string, label: w(`ops.camp.aud.${group}`) })),
    ...(segments.data ?? []).map((segment) => ({ value: segment.id, label: `${segment.name} · ${w('ops.camp.reachLine', { count: number(segment.customers) })}` })),
  ];
  const pickTemplate = (value: string) => {
    draft.setTemplate(value);
    const text = templates.data?.find((row) => row.name === value)?.body;
    if (text && !draft.body.trim()) {
      draft.setBody(text);
    }
  };
  return (
    <div className="space-y-4">
      <TextField label={w('ops.camp.name')} maxLength={80} value={draft.name} onChange={(event) => draft.setName(event.target.value)} />
      <SelectField label={w('ops.camp.audience')} hint={draft.reach ? w('ops.camp.reachLine', { count: number(draft.reach.total) }) : undefined} value={draft.audience} onChange={(event) => draft.setAudience(event.target.value)} options={groups} />
      <Labeled label={w('ops.camp.channel')} hint={w('ops.camp.optOut')}>
        <select className={control} value={draft.channel} onChange={(event) => draft.setChannel(event.target.value as Channel)}>
          <option value="BEST">{w('ops.camp.best')}</option>
          <option value="WHATSAPP">{w('ops.camp.ch.WHATSAPP')}</option>
          <option value="PUSH">{w('ops.camp.ch.PUSH')}</option>
          <option value="SMS">{w('ops.camp.ch.SMS')}</option>
        </select>
      </Labeled>
      {draft.channel === 'BEST' || draft.channel === 'WHATSAPP' ? (
        <SelectField
          label={w('ops.camp.template')}
          value={draft.template}
          onChange={(event) => pickTemplate(event.target.value)}
          options={[{ value: '', label: w('ops.camp.noTemplate') }, ...(templates.data ?? []).map((row) => ({ value: row.name, label: `${row.name} · ${row.languages.join(', ')}` }))]}
        />
      ) : null}
      <Labeled label={w('ops.camp.message')}>
        <textarea className={`${control} h-auto min-h-24 py-2.5`} maxLength={1000} value={draft.body} onChange={(event) => draft.setBody(event.target.value)} />
      </Labeled>
      <div className="grid grid-cols-2 gap-3">
        <TextField label={w('ops.camp.sendOn')} type="date" value={draft.date} onChange={(event) => draft.setDate(event.target.value)} />
        <TextField label={w('ops.camp.time')} type="time" value={draft.time} disabled={!draft.date} onChange={(event) => draft.setTime(event.target.value)} />
      </div>
      <p className="text-xs text-[#4A5A52]">{w('ops.camp.quiet')}</p>
      {draft.error ? <Notice tone="danger">{draft.error}</Notice> : null}
    </div>
  );
}

export function CampaignQuickForm({ start, onSaved }: { start: Campaign | null; onSaved: (text: string) => void }) {
  const words = useWords();
  const draft = useCampaignDraft(start, onSaved);
  return (
    <Panel title={words.w('ops.camp.tab.new')}>
      <CampaignFields draft={draft} />
      <div className="mt-4 flex flex-wrap justify-end gap-3">
        <button type="button" className={buttons.secondary} disabled={draft.busy || !draft.ready} onClick={() => void draft.save(true)}>{words.w('ops.camp.draft')}</button>
        <button type="button" className={buttons.primary} disabled={draft.busy || !draft.ready || !draft.audience} onClick={() => void draft.save(false)}>{sendLabel(draft, words)}</button>
      </div>
    </Panel>
  );
}
