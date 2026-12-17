'use client';

import { Plus } from 'lucide-react';
import { Fragment, useState } from 'react';
import { Badge, DataTable, Drawer, Notice, Segmented, SelectField, TextField, area, buttons, type BadgeTone } from '@/components/kit';
import { panel } from '@/components/screen';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Language = 'EN' | 'UR';
type Status = 'PENDING' | 'APPROVED' | 'REJECTED';
type Category = 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
type Template = {
  id: string;
  name: string;
  language: Language;
  category: string;
  status: Status;
  approved: boolean;
  variables: string[];
  body: string;
  buttons: string[];
  metaId: string;
  lastUsedAt: string | null;
};
/** One name in Meta, with a row for each language it is approved in. */
type Group = { name: string; rows: Template[] };

const statusTone: Record<Status, BadgeTone> = { APPROVED: 'success', PENDING: 'warning', REJECTED: 'danger' };
const CATEGORIES: Category[] = ['UTILITY', 'MARKETING', 'AUTHENTICATION'];

function groupOf(rows: readonly Template[]): Group[] {
  const groups = new Map<string, Template[]>();
  for (const row of rows) {
    groups.set(row.name, [...(groups.get(row.name) ?? []), row]);
  }
  return [...groups.entries()].map(([name, list]) => ({ name, rows: list.sort((a, b) => a.language.localeCompare(b.language)) }));
}

/** Rejected beats pending beats approved: the worst state is the one someone has to act on. */
function groupStatus(group: Group): Status {
  return group.rows.some((row) => row.status === 'REJECTED') ? 'REJECTED' : group.rows.some((row) => row.status === 'PENDING') ? 'PENDING' : 'APPROVED';
}

function lastUsed(group: Group): string | null {
  return group.rows.map((row) => row.lastUsedAt).filter((value): value is string => value !== null).sort().at(-1) ?? null;
}

const placeholders = (body: string) => new Set(body.match(/\{\{\d+\}\}/g) ?? []).size;

export default function TemplatesPage() {
  const { w, day } = useWords();
  const canWrite = useCan('support.write');
  const { data, error, reload } = useLoad<Template[]>('/message-templates');
  const [picked, setPicked] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language>('EN');
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const [note, setNote] = useState('');
  const groups = groupOf(data ?? []);
  const group = groups.find((row) => row.name === picked) ?? groups[0];
  const shown = group?.rows.find((row) => row.language === language) ?? group?.rows[0];

  return (
    <div className="space-y-4">
      {canWrite ? (
        <button type="button" className={`${buttons.primary} absolute end-8 top-8`} onClick={() => { setNote(''); setEditing('new'); }}>
          <Plus className="size-4" aria-hidden="true" />
          {w('desk.tpl.add')}
        </button>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className={panel}>
          <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.tpl.panel')}</h2>
          <DataTable
            rows={groups}
            rowKey={(row) => row.name}
            empty={w('desk.tpl.empty')}
            selectedKey={group?.name}
            onSelect={(row) => {
              setPicked(row.name);
              setLanguage(row.rows[0]?.language ?? 'EN');
            }}
            columns={[
              { key: 'name', label: w('desk.tpl.col.name'), cell: (row) => <span className="font-semibold">{row.name}</span> },
              { key: 'category', label: w('desk.tpl.col.category'), cell: (row) => w(`desk.tpl.cat.${(row.rows[0]?.category ?? 'UTILITY') as Category}`) },
              { key: 'language', label: w('desk.tpl.col.language'), cell: (row) => row.rows.map((item) => w(`desk.tpl.lang.${item.language}`)).join(', ') },
              {
                key: 'status',
                label: w('desk.tpl.col.status'),
                cell: (row) => {
                  const status = groupStatus(row);
                  return <Badge tone={statusTone[status]}>{w(`desk.tpl.st.${status}`)}</Badge>;
                },
              },
              {
                key: 'used',
                label: w('desk.tpl.col.used'),
                cell: (row) => {
                  const at = lastUsed(row);
                  return at ? day(at, true) : w('desk.tpl.never');
                },
              },
            ]}
          />
        </section>
        <section className={panel}>
          {group && shown ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <h2 className="truncate text-base font-semibold text-[#0E2218]">{w('desk.tpl.preview', { name: group.name })}</h2>
                <Badge tone={statusTone[shown.status]}>{w(`desk.tpl.st.${shown.status}`)}</Badge>
              </div>
              {group.rows.length > 1 ? (
                <div className="mt-3">
                  <Segmented value={shown.language} onChange={setLanguage} options={group.rows.map((row) => ({ value: row.language, label: w(`desk.tpl.lang.${row.language}`) }))} />
                </div>
              ) : null}
              <div className="mt-3 rounded-xl bg-[#E8F3EC] p-3 text-sm text-[#0E2218]" dir={shown.language === 'UR' ? 'rtl' : 'ltr'}>
                {shown.body ? <Body text={shown.body} /> : <p className="text-[#4A5A52]">{w('desk.tpl.noBody')}</p>}
                {shown.buttons.length > 0 ? <p className="mt-2 border-t border-[#C7E3D0] pt-2 text-center font-semibold text-[#0A6B32]">{shown.buttons.join('  ·  ')}</p> : null}
              </div>
              <dl className="mt-3 divide-y divide-[#E2E9E5] text-sm">
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#4A5A52]">{w('desk.tpl.variables')}</dt>
                  <dd className="text-end font-semibold text-[#0E2218]" title={shown.variables.join(', ')}>{shown.variables.length}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#4A5A52]">{w('desk.tpl.buttons')}</dt>
                  <dd className="font-semibold text-[#0E2218]">{shown.buttons.length ? w('desk.tpl.quickReplies', { count: shown.buttons.length }) : w('desk.tpl.none')}</dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#4A5A52]">{w('desk.tpl.metaId')}</dt>
                  <dd className="font-semibold text-[#0E2218]">{shown.metaId || '—'}</dd>
                </div>
              </dl>
              {canWrite ? (
                <button type="button" className={`${buttons.secondary} mt-3 w-full`} onClick={() => { setNote(''); setEditing(shown); }}>
                  {w('desk.tpl.edit')}
                </button>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-[#4A5A52]">{w('desk.tpl.pick')}</p>
          )}
        </section>
      </div>
      {editing ? (
        <TemplateForm
          key={editing === 'new' ? 'new' : editing.id}
          template={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            setNote(w('desk.tpl.saved'));
            setPicked(saved.name);
            setLanguage(saved.language);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

/** The message with its {{1}} places marked, so staff see where the values go. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(\{\{\d+\}\})/g);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part, index) =>
        /^\{\{\d+\}\}$/.test(part) ? (
          <mark key={index} className="rounded bg-[#FDE68A] px-0.5 text-[#0E2218]">{part}</mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </p>
  );
}

const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);

function TemplateForm({ template, onClose, onSaved }: { template: Template | null; onClose: () => void; onSaved: (saved: Template) => void }) {
  const { w } = useWords();
  const { busy, error, act } = useAct();
  const [name, setName] = useState(template?.name ?? '');
  const [language, setLanguage] = useState<Language>(template?.language ?? 'EN');
  const [category, setCategory] = useState<Category>((template?.category as Category | undefined) ?? 'UTILITY');
  const [status, setStatus] = useState<Status>(template?.status ?? 'PENDING');
  const [body, setBody] = useState(template?.body ?? '');
  const [variables, setVariables] = useState((template?.variables ?? []).join('\n'));
  const [quick, setQuick] = useState((template?.buttons ?? []).join('\n'));
  const [metaId, setMetaId] = useState(template?.metaId ?? '');
  const named = lines(variables).length;
  const places = placeholders(body);

  const save = async () => {
    const content = { category, status, body: body.trim(), variables: lines(variables), buttons: lines(quick).slice(0, 3), metaId: metaId.trim() };
    const saved = template
      ? await act<Template>('PATCH', `/message-templates/${template.id}`, content)
      : await act<Template>('POST', '/message-templates', { name: name.trim(), language, ...content });
    if (saved) {
      onSaved(saved);
    }
  };

  return (
    <Drawer
      open
      title={template ? w('desk.tpl.editTitle', { name: template.name, language: w(`desk.tpl.lang.${template.language}`) }) : w('desk.tpl.addTitle')}
      lead={template ? undefined : w('desk.tpl.addLead')}
      closeLabel={w('desk.tpl.cancel')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.tpl.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || (!template && !/^[a-z0-9_]+$/.test(name.trim()))} onClick={() => void save()}>{w('desk.tpl.save')}</button>
        </>
      }
    >
      <div className="space-y-4">
        {template ? null : (
          <>
            <TextField label={w('desk.tpl.name')} hint={w('desk.tpl.nameHint')} value={name} maxLength={512} spellCheck={false} onChange={(event) => setName(event.target.value.toLowerCase())} />
            <Segmented label={w('desk.tpl.col.language')} value={language} onChange={setLanguage} options={[{ value: 'EN', label: w('desk.tpl.lang.EN') }, { value: 'UR', label: w('desk.tpl.lang.UR') }]} />
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <SelectField label={w('desk.tpl.col.category')} value={category} onChange={(event) => setCategory(event.target.value as Category)} options={CATEGORIES.map((value) => ({ value, label: w(`desk.tpl.cat.${value}`) }))} />
          <SelectField
            label={w('desk.tpl.col.status')}
            hint={w('desk.tpl.statusHint')}
            value={status}
            onChange={(event) => setStatus(event.target.value as Status)}
            options={(['PENDING', 'APPROVED', 'REJECTED'] as const).map((value) => ({ value, label: w(`desk.tpl.st.${value}`) }))}
          />
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tpl.body')}</span>
          <textarea className={area} rows={5} maxLength={1024} dir={language === 'UR' ? 'rtl' : 'ltr'} value={body} onChange={(event) => setBody(event.target.value)} />
          <span className="mt-1 block text-xs text-[#4A5A52]">{w('desk.tpl.bodyHint')}</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tpl.variablesField')}</span>
          <textarea className={area} rows={3} value={variables} onChange={(event) => setVariables(event.target.value)} />
          <span className={`mt-1 block text-xs ${places !== named && body.trim() ? 'text-[#B45309]' : 'text-[#4A5A52]'}`}>
            {places !== named && body.trim() ? w('desk.tpl.mismatch', { count: places, named }) : w('desk.tpl.variablesHint')}
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.tpl.buttonsField')}</span>
          <textarea className={area} rows={3} value={quick} onChange={(event) => setQuick(event.target.value)} />
          <span className="mt-1 block text-xs text-[#4A5A52]">{w('desk.tpl.buttonsHint')}</span>
        </label>
        <TextField label={w('desk.tpl.metaId')} value={metaId} maxLength={64} inputMode="numeric" onChange={(event) => setMetaId(event.target.value)} />
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </div>
    </Drawer>
  );
}
