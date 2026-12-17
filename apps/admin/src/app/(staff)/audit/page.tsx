'use client';

import { messages, type MessageKey } from '@zk/i18n';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, DataTable, Notice, SearchBox, buttons, control } from '@/components/kit';
import { panel } from '@/components/screen';
import { isoDaysAgo, saveFile, useAct, useLoad, useWords, type Words } from '@/lib/page';
import { useSession } from '@/lib/session';

type Change = { key: string; from: string | number | boolean | null; to: string | number | boolean | null };
type Row = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  role: string | null;
  action: string;
  entity: string;
  entityId: string;
  label: string | null;
  changes: Change[];
  failed: boolean;
  ip: string | null;
  createdAt: string;
};
type Page = { rows: Row[]; total: number; page: number; size: number; users: { id: string; name: string }[] };
type Method = '' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
type Range = '1' | '7' | '30' | '90' | 'all';

const RANGES: Range[] = ['1', '7', '30', '90', 'all'];
const METHODS: Exclude<Method, ''>[] = ['POST', 'PATCH', 'PUT', 'DELETE'];
const SEARCH_WAIT_MS = 300;

const slug = (text: string) => text.replace(/[^A-Za-z0-9]+/g, '_');
const known = (key: string): key is MessageKey => key in messages.en;

/** "Accepted payment" for a known route; otherwise "Changed" plus what was touched. */
function actionText(w: Words['w'], row: Row): string {
  const key = `desk.au.a.${slug(row.entity)}.${slug(row.action)}`;
  if (known(key)) {
    return w(key);
  }
  const method = row.action.split(' ')[0];
  return w(method === 'DELETE' ? 'desk.au.gen.removed' : method === 'POST' ? 'desk.au.gen.created' : 'desk.au.gen.changed');
}

function recordText(w: Words['w'], row: Row): string {
  const key = `desk.au.e.${slug(row.entity)}`;
  const kind = known(key) ? w(key) : row.entity;
  // A number staff know (INV-0408, #T-0012) says more than the kind of record.
  if (row.label) {
    return /^(#?T|INV|CN|PM)-/.test(row.label) ? row.label : `${kind} · ${row.label}`;
  }
  return kind;
}

const shown = (value: Change['from']) => (value === null || value === '' ? '—' : String(value));

function roleText(w: Words['w'], role: string | null): string {
  const key = `admin.roles.${role ?? ''}`;
  return role && known(key) ? w(key).toLowerCase() : '';
}

export default function AuditPage() {
  const { w, day, clock, number } = useWords();
  const { call } = useSession();
  const { busy, setError, error: actError } = useAct();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [userId, setUserId] = useState('');
  const [method, setMethod] = useState<Method>('');
  const [range, setRange] = useState<Range>('7');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(text.trim());
      setPage(1);
    }, SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const query = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(userId ? { userId } : {}),
    ...(method ? { method } : {}),
    ...(range === 'all' ? {} : { from: isoDaysAgo(Number(range) - 1) }),
  });
  const { data, error } = useLoad<Page>(`/audit?${query.toString()}&page=${page}`);
  const total = data?.total ?? 0;
  const size = data?.size ?? 50;
  const first = total === 0 ? 0 : (page - 1) * size + 1;
  const last = Math.min(page * size, total);

  const exportCsv = async () => {
    setExporting(true);
    setNote('');
    try {
      const response = await call(`/audit/export?${query.toString()}`);
      const body = (await response.json().catch(() => null)) as { csv?: string; message?: string } | null;
      if (!response.ok || typeof body?.csv !== 'string') {
        setError(body?.message ?? response.statusText);
        return;
      }
      saveFile(`audit-${isoDaysAgo(0)}.csv`, body.csv);
      setNote(w('desk.au.exported', { count: number(Math.max(0, body.csv.split('\n').length - 1)) }));
    } finally {
      setExporting(false);
    }
  };

  const filter = (apply: () => void) => {
    apply();
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <button type="button" className={`${buttons.secondary} absolute end-8 top-8`} disabled={exporting || busy} onClick={() => void exportCsv()}>
        <Download className="size-4" aria-hidden="true" />
        {w('desk.au.export')}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox label={w('desk.au.search')} value={text} onChange={setText} />
        <div className="w-44">
          <select className={control} aria-label={w('desk.au.allUsers')} value={userId} onChange={(event) => filter(() => setUserId(event.target.value))}>
          <option value="">{w('desk.au.allUsers')}</option>
          {data?.users.map((user) => (
            <option key={user.id} value={user.id}>{user.name}</option>
          ))}
        </select>
        </div>
        <div className="w-44">
          <select className={control} aria-label={w('desk.au.allActions')} value={method} onChange={(event) => filter(() => setMethod(event.target.value as Method))}>
          <option value="">{w('desk.au.allActions')}</option>
          {METHODS.map((value) => (
            <option key={value} value={value}>{w(`desk.au.m.${value}`)}</option>
          ))}
        </select>
        </div>
        <div className="w-44">
          <select className={control} aria-label={w('desk.au.range.7')} value={range} onChange={(event) => filter(() => setRange(event.target.value as Range))}>
          {RANGES.map((value) => (
            <option key={value} value={value}>{w(`desk.au.range.${value}`)}</option>
          ))}
        </select>
        </div>
      </div>
      {error || actError ? <Notice tone="danger">{error || actError}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <section className={panel}>
        <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.au.panel')}</h2>
        <DataTable
          rows={data?.rows ?? []}
          rowKey={(row) => row.id}
          empty={data ? w('desk.au.empty') : '…'}
          selectedKey={open ?? undefined}
          onSelect={(row) => setOpen((current) => (current === row.id ? null : row.id))}
          columns={[
            { key: 'time', label: w('desk.au.col.time'), cell: (row) => <span className="whitespace-nowrap">{day(row.createdAt)}, {clock(row.createdAt)}</span> },
            {
              key: 'user',
              label: w('desk.au.col.user'),
              cell: (row) =>
                row.actorName ? (
                  <span className="whitespace-nowrap">
                    {row.actorName}
                    {row.role ? <span className="text-[#4A5A52]"> ({roleText(w, row.role)})</span> : null}
                  </span>
                ) : (
                  <span className="text-[#4A5A52]">{row.action.startsWith('POST login') || row.entity === 'auth' ? w('desk.au.someone') : w('desk.au.system')}</span>
                ),
            },
            {
              key: 'action',
              label: w('desk.au.col.action'),
              cell: (row) => (
                <span className="flex flex-wrap items-center gap-1.5">
                  {actionText(w, row)}
                  {row.failed ? <Badge tone="danger">{w('desk.au.failed')}</Badge> : null}
                </span>
              ),
            },
            { key: 'record', label: w('desk.au.col.record'), cell: (row) => <span className="font-semibold">{recordText(w, row)}</span> },
            {
              key: 'change',
              label: w('desk.au.col.change'),
              cell: (row) =>
                row.changes.length === 0 ? (
                  <span className="text-[#4A5A52]">—</span>
                ) : (
                  <span className="block max-w-md">
                    {(open === row.id ? row.changes : row.changes.slice(0, 2)).map((change) => (
                      <span key={change.key} className="block truncate">
                        <span className="text-[#4A5A52]">{change.key}: </span>
                        {change.from === null ? shown(change.to) : `${shown(change.from)} → ${shown(change.to)}`}
                      </span>
                    ))}
                    {open === row.id && row.ip ? <span className="block text-xs text-[#4A5A52]">{w('desk.au.ip', { ip: row.ip })}</span> : null}
                    {open !== row.id && row.changes.length > 2 ? <span className="text-xs text-[#4A5A52]">+{row.changes.length - 2}</span> : null}
                  </span>
                ),
            },
          ]}
        />
        <div className="mt-3 flex items-center justify-between gap-3 text-sm text-[#4A5A52]">
          <span>{w('desk.au.count', { from: number(first), to: number(last), total: number(total) })}</span>
          <span className="flex gap-2">
            <button type="button" className={buttons.secondary} disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{w('desk.au.prev')}</button>
            <button type="button" className={buttons.secondary} disabled={last >= total} onClick={() => setPage((value) => value + 1)}>{w('desk.au.next')}</button>
          </span>
        </div>
      </section>
    </div>
  );
}
