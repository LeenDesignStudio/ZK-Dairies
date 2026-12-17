'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import { CampaignHeader } from '@/components/campaign-form';
import { DataTable, Notice, TextField, buttons, control } from '@/components/kit';
import { Panel } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';
import { CHOICES, FIELDS, rulesText, type Field, type Rule, type Segment, type ZoneName } from '@/lib/segments';

type Line = { key: number; field: Field; value: string };
type CustomerPage = { zones: ZoneName[] };

const OPERATOR = { pausedDays: 'ops.seg.atLeast', wallet: 'ops.seg.under', spend: 'ops.seg.over' } as const;
const isMoney = (field: Field) => field === 'wallet' || field === 'spend';

function lineOf(rule: Rule, key: number): Line {
  return { key, field: rule.field, value: isMoney(rule.field) ? String(Number(rule.value) / 100) : String(rule.value) };
}

function ruleOf(line: Line): Rule | null {
  if (isMoney(line.field)) {
    const paisa = rupeesToPaisa(line.value);
    return paisa === null || paisa <= 0 ? null : { field: line.field, value: paisa };
  }
  if (line.field === 'pausedDays') {
    const days = Number(line.value);
    return Number.isInteger(days) && days >= 1 && days <= 365 ? { field: line.field, value: days } : null;
  }
  return line.value ? { field: line.field, value: line.value } : null;
}

export default function SegmentsPage() {
  const words = useWords();
  const { w, number, dayWord } = words;
  const canWrite = useCan('support.write');
  const { data, error, reload } = useLoad<Segment[]>('/ops/segments');
  const zones = useLoad<CustomerPage>('/customers').data?.zones ?? [];
  const [editing, setEditing] = useState<Segment | null>(null);
  const [round, setRound] = useState(0);
  const start = (segment: Segment | null) => {
    setEditing(segment);
    setRound((value) => value + 1);
  };
  return (
    <div className="space-y-5">
      <CampaignHeader active="/segments">
        {canWrite ? <button type="button" className={buttons.primary} onClick={() => start(null)}>{w('ops.seg.new')}</button> : null}
      </CampaignHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className={`grid items-start gap-4 ${canWrite ? 'xl:grid-cols-[minmax(0,1fr)_420px]' : ''}`}>
        <Panel title={w('ops.seg.saved')}>
          <DataTable
            rows={data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            selectedKey={editing?.id}
            onSelect={canWrite ? start : undefined}
            columns={[
              { key: 'name', label: w('ops.seg.segment'), cell: (row) => <span className="font-semibold">{row.name}</span> },
              { key: 'rule', label: w('ops.seg.rule'), cell: (row) => <span className="text-[#4A5A52]">{rulesText(row.rules, zones, words)}</span> },
              { key: 'customers', label: w('ops.seg.customers'), end: true, cell: (row) => number(row.customers) },
              { key: 'updated', label: w('ops.seg.updated'), cell: (row) => dayWord(row.updatedAt) },
            ]}
          />
        </Panel>
        {canWrite ? (
          <Editor
            key={round}
            segment={editing}
            zones={zones}
            onDone={() => {
              start(null);
              void reload();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function Editor({ segment, zones, onDone }: { segment: Segment | null; zones: ZoneName[]; onDone: () => void }) {
  const { w, number } = useWords();
  const { busy, error, setError, act } = useAct();
  const [name, setName] = useState(segment?.name ?? '');
  const [lines, setLines] = useState<Line[]>(segment ? segment.rules.map(lineOf) : [{ key: 0, field: 'status', value: 'PAUSED' }]);
  const rules = lines.flatMap((line) => ruleOf(line) ?? []);
  const complete = lines.length > 0 && rules.length === lines.length;
  const count = useLoad<{ customers: number }>(complete ? `/ops/segments/count?rules=${encodeURIComponent(JSON.stringify(rules))}` : null);

  const change = (key: number, next: Partial<Line>) => setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...next } : row)));
  const save = async () => {
    if (!complete || !name.trim()) {
      setError(w('ops.seg.fill'));
      return;
    }
    if (await act(segment ? 'PATCH' : 'POST', segment ? `/ops/segments/${segment.id}` : '/ops/segments', { name: name.trim(), rules })) {
      onDone();
    }
  };
  const remove = async () => {
    if (segment && (await act('DELETE', `/ops/segments/${segment.id}`))) {
      onDone();
    }
  };

  return (
    <Panel title={w(segment ? 'ops.seg.edit' : 'ops.seg.new')}>
      <div className="space-y-4">
        <TextField label={w('ops.name')} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <p className="text-xs font-semibold text-[#0E2218]">{w('ops.seg.matchAll')}</p>
        {lines.map((line) => (
          <div key={line.key} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2">
            <select
              className={control}
              aria-label={w('ops.seg.rule')}
              value={line.field}
              onChange={(event) => {
                const field = event.target.value as Field;
                change(line.key, { field, value: CHOICES[field]?.[0] ?? (field === 'zone' ? (zones[0]?.id ?? '') : '') });
              }}
            >
              {FIELDS.map((field) => <option key={field} value={field}>{w(`ops.seg.f.${field}`)}</option>)}
            </select>
            <span className="text-sm text-[#4A5A52]">{w(line.field in OPERATOR ? OPERATOR[line.field as keyof typeof OPERATOR] : 'ops.seg.is')}</span>
            <Value line={line} zones={zones} onChange={(value) => change(line.key, { value })} />
            <button type="button" className="rounded-lg p-1.5 text-[#4A5A52] hover:bg-[#F1F4F2] disabled:opacity-40" aria-label={w('ops.seg.remove')} disabled={lines.length === 1} onClick={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}>
              <X className="size-4" />
            </button>
          </div>
        ))}
        {lines.length < 8 ? (
          <button type="button" className={buttons.link} onClick={() => setLines((rows) => [...rows, { key: Math.max(...rows.map((row) => row.key)) + 1, field: 'pausedDays', value: '14' }])}>{w('ops.seg.add')}</button>
        ) : null}
        <Notice>{w('ops.seg.match', { count: complete && count.data ? number(count.data.customers) : '—' })}</Notice>
        {error || count.error ? <Notice tone="danger">{error || count.error}</Notice> : null}
        <div className="flex items-center justify-between gap-3">
          {segment ? <button type="button" className={buttons.dangerLink} disabled={busy} onClick={() => void remove()}>{w('ops.seg.delete')}</button> : <span />}
          <button type="button" className={buttons.primary} disabled={busy} onClick={() => void save()}>{w('ops.seg.save')}</button>
        </div>
      </div>
    </Panel>
  );
}

function Value({ line, zones, onChange }: { line: Line; zones: ZoneName[]; onChange: (value: string) => void }) {
  const { w } = useWords();
  const choices = line.field === 'zone' ? zones.map((zone) => ({ value: zone.id, label: zone.name })) : CHOICES[line.field]?.map((value) => ({ value, label: w(`ops.seg.v.${value}` as Parameters<typeof w>[0]) }));
  if (choices) {
    return (
      <select className={control} aria-label={w(`ops.seg.f.${line.field}`)} value={line.value} onChange={(event) => onChange(event.target.value)}>
        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    );
  }
  return <input className={control} aria-label={w(`ops.seg.f.${line.field}`)} inputMode="decimal" placeholder={isMoney(line.field) ? 'PKR' : w('ops.seg.days')} value={line.value} onChange={(event) => onChange(event.target.value)} />;
}
