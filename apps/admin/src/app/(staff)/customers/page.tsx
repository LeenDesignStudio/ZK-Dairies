'use client';

import { Upload, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CustomerForm } from '@/components/customer-form';
import { CustomersTabs } from '@/components/customers-tabs';
import { Badge, DataTable, Notice, SearchBox, buttons, control, type BadgeTone } from '@/components/kit';
import { PageHeader, panel } from '@/components/screen';
import type { MessageKey } from '@zk/i18n';
import { maskPhone, useCan, useLoad, useWords } from '@/lib/page';

type Status = 'ACTIVE' | 'PAUSED' | 'NEW' | 'OVERDUE' | 'STOPPED' | 'LEAD';
type Person = {
  id: string;
  name: string;
  phone: string;
  address: string;
  zone: string;
  plan: { qty: number; unit: string; slot: 'MORNING' | 'EVENING' } | null;
  balance: number;
  since: string;
  status: Status;
};
type Page = { rows: Person[]; total: number; page: number; size: number; counts: { active: number; paused: number; leads: number }; zones: { id: string; name: string }[] };

const SIZE = 20;
const tones: Record<Status, BadgeTone> = { ACTIVE: 'success', NEW: 'brand', PAUSED: 'warning', OVERDUE: 'danger', STOPPED: 'neutral', LEAD: 'neutral' };
const statuses: Status[] = ['ACTIVE', 'NEW', 'PAUSED', 'OVERDUE', 'STOPPED', 'LEAD'];

export default function CustomersPage() {
  const { w, money, number, day } = useWords();
  const router = useRouter();
  const canAdd = useCan('support.write');
  const canImport = useCan('users.write');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [slot, setSlot] = useState('');
  const [due, setDue] = useState(false);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState('');

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const params = new URLSearchParams({ page: String(page), size: String(SIZE) });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (zoneId) params.set('zoneId', zoneId);
  if (slot) params.set('slot', slot);
  if (due) params.set('due', '1');
  const { data, error, reload } = useLoad<Page>(`/customers?${params.toString()}`);
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * SIZE + 1;
  const to = Math.min(page * SIZE, total);

  return (
    <div className="space-y-5">
      <PageHeader
        title={w('desk.cust.title')}
        lead={data ? w('desk.cust.lead', { active: number(data.counts.active), paused: number(data.counts.paused), leads: number(data.counts.leads) }) : undefined}
      >
        {canImport ? (
          <Link href="/customers/import" className={buttons.secondary}>
            <Upload className="size-4" aria-hidden="true" />
            {w('desk.cust.importCsv')}
          </Link>
        ) : null}
        {canAdd ? (
          <button type="button" className={buttons.primary} onClick={() => setAdding(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            {w('desk.cust.add')}
          </button>
        ) : null}
      </PageHeader>
      <CustomersTabs active="/customers" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-72">
          <SearchBox value={typed} onChange={setTyped} label={w('desk.cust.search')} />
        </div>
        <Filter label={w('desk.cust.status')} value={status} onChange={filter(setStatus)} options={statuses.map((value) => ({ value, label: w(`desk.cust.st.${value}`) }))} />
        <Filter label={w('desk.cust.zone')} value={zoneId} onChange={filter(setZoneId)} options={(data?.zones ?? []).map((zone) => ({ value: zone.id, label: zone.name }))} />
        <Filter label={w('desk.cust.slot')} value={slot} onChange={filter(setSlot)} options={[{ value: 'MORNING', label: w('desk.man.morning') }, { value: 'EVENING', label: w('desk.man.evening') }]} />
        <label className="flex h-10 items-center gap-2 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]">
          <input type="checkbox" className="size-4 accent-[#00803A]" checked={due} onChange={(event) => { setDue(event.target.checked); setPage(1); }} />
          {w('desk.cust.due')}
        </label>
        <span className="ms-auto text-sm text-[#4A5A52]">{w('desk.cust.results', { count: number(total) })}</span>
      </div>
      <section className={panel}>
        <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.cust.panel')}</h2>
        <DataTable
          rows={data?.rows ?? []}
          rowKey={(row) => row.id}
          empty={w('desk.cust.empty')}
          onSelect={(row) => router.push(row.status === 'LEAD' ? '/customers/leads' : `/customers/${row.id}`)}
          columns={[
            { key: 'name', label: w('desk.cust.col.customer'), cell: (row) => <span className="font-semibold">{row.name}</span> },
            { key: 'phone', label: w('desk.cust.col.phone'), cell: (row) => maskPhone(row.phone) },
            { key: 'zone', label: w('desk.cust.col.zone'), cell: (row) => row.zone || '—' },
            {
              key: 'plan',
              label: w('desk.cust.col.plan'),
              cell: (row) => (row.plan ? w('desk.cust.plan', { qty: row.plan.qty, unit: row.plan.unit, slot: w(row.plan.slot === 'MORNING' ? 'desk.cust.morning' : 'desk.cust.evening') }) : '—'),
            },
            { key: 'balance', label: w('desk.cust.col.balance'), end: true, cell: (row) => (row.status === 'LEAD' ? '—' : <span className={row.balance > 0 ? 'text-[#B91C1C]' : ''}>{money(row.balance)}</span>) },
            { key: 'since', label: w('desk.cust.col.since'), cell: (row) => day(row.since) },
            { key: 'status', label: w('desk.cust.col.status'), cell: (row) => <Badge tone={tones[row.status]}>{w(`desk.cust.st.${row.status}` as MessageKey)}</Badge> },
          ]}
        />
        <div className="mt-4 flex items-center justify-between text-sm text-[#4A5A52]">
          <span>{w('desk.cust.showing', { from: number(from), to: number(to), total: number(total) })}</span>
          <div className="flex gap-2">
            <button type="button" className={buttons.secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>{w('desk.cust.prev')}</button>
            <button type="button" className={buttons.secondary} disabled={to >= total} onClick={() => setPage(page + 1)}>{w('desk.cust.next')}</button>
          </div>
        </div>
      </section>
      {adding ? (
        <CustomerForm
          open
          onClose={() => setAdding(false)}
          onDone={(id, name) => {
            setAdding(false);
            setDone(w('desk.form.done', { name }));
            void reload();
            router.push(`/customers/${id}`);
          }}
        />
      ) : null}
    </div>
  );
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const { w } = useWords();
  return (
    <div className="w-44">
      <select className={control} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{label}: {w('desk.cust.any')}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{label}: {option.label}</option>
        ))}
      </select>
    </div>
  );
}
