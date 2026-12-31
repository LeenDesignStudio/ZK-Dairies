'use client';

import { Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { CustomerForm, type LeadStart } from '@/components/customer-form';
import { GoogleMapsLink } from '@/components/google-maps-link';
import { CustomersTabs } from '@/components/customers-tabs';
import { Badge, DataTable, Notice, SearchBox, buttons, control, type BadgeTone } from '@/components/kit';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { saveFile, useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

type LeadState = 'OUT_OF_ZONE' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';
type Lead = LeadStart & { phone: string; wantedUnit: string | null; status: LeadState; customerId: string | null; at: string };
type Stats = { thisMonth: number; change: number; topArea: { name: string; count: number } | null; converted: number; litresPerDay: number; open: number };

const tones: Record<LeadState, BadgeTone> = { OUT_OF_ZONE: 'brand', CONTACTED: 'warning', CONVERTED: 'success', NOT_INTERESTED: 'neutral' };
const editable: LeadState[] = ['OUT_OF_ZONE', 'CONTACTED', 'NOT_INTERESTED'];

export default function LeadsPage() {
  const { w, number, day } = useWords();
  const { call } = useSession();
  const canWrite = useCan('support.write');
  const { data, error, reload } = useLoad<{ stats: Stats; rows: Lead[] }>('/customers/leads');
  const { act, error: saveError } = useAct();
  const [query, setQuery] = useState('');
  const [converting, setConverting] = useState<Lead | null>(null);
  const [note, setNote] = useState('');

  const text = query.trim().toLowerCase();
  const rows = (data?.rows ?? []).filter((row) => !text || `${row.name} ${row.phone} ${row.area}`.toLowerCase().includes(text));
  const stats = data?.stats;
  const wanted = (row: Lead) =>
    row.wantedQty ? `${row.wantedQty} × ${row.wantedUnit ?? ''}${row.wantedSlot ? ` · ${w(row.wantedSlot === 'EVENING' ? 'desk.cust.evening' : 'desk.cust.morning')}` : ''}` : '—';

  const setStatus = async (row: Lead, status: LeadState) => {
    if (await act('PATCH', `/customers/leads/${row.id}`, { status })) {
      setNote(w('desk.leads.saved'));
      await reload();
    }
  };
  const exportCsv = async () => {
    const response = await call('/customers/leads/export').catch(() => null);
    const body = (await response?.json().catch(() => null)) as { csv?: string } | null;
    if (body?.csv) {
      saveFile('leads.csv', body.csv);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={w('desk.cust.title')} lead={w('desk.cust.leadsLead')}>
        <button type="button" className={buttons.secondary} onClick={() => void exportCsv()}>
          <Download className="size-4" aria-hidden="true" />
          {w('desk.leads.export')}
        </button>
      </PageHeader>
      <CustomersTabs active="/customers/leads" />
      {error || saveError ? <Notice tone="danger">{error || saveError}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {stats ? (
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label={w('desk.leads.month')} value={number(stats.thisMonth)} detail={w('desk.leads.change', { sign: stats.change >= 0 ? '+' : '−', count: number(Math.abs(stats.change)) })} />
          <StatCard label={w('desk.leads.top')} value={stats.topArea?.name ?? '—'} detail={stats.topArea ? w('desk.leads.topCount', { count: number(stats.topArea.count) }) : undefined} />
          <StatCard label={w('desk.leads.converted')} value={number(stats.converted)} detail={w('desk.leads.convertedHint')} />
          <StatCard label={w('desk.leads.wanted')} value={w('desk.leads.wantedValue', { litres: number(Math.round(stats.litresPerDay * 10) / 10) })} detail={w('desk.leads.wantedHint')} />
        </div>
      ) : null}
      <section className={panel}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.leads.panel')}</h2>
          <SearchBox value={query} onChange={setQuery} label={w('desk.leads.search')} />
        </div>
        <DataTable
          rows={rows}
          rowKey={(row) => row.id}
          empty={w('desk.leads.empty')}
          columns={[
            { key: 'name', label: w('desk.leads.col.name'), cell: (row) => <span className="font-semibold">{row.name}</span> },
            { key: 'phone', label: w('desk.leads.col.phone'), cell: (row) => <span dir="ltr">{row.phone}</span> },
            {
              key: 'area',
              label: w('desk.leads.col.area'),
              cell: (row) => (
                <span className="flex flex-col items-start gap-0.5">
                  <span>{row.area || '—'}</span>
                  {row.lat && row.lng && Number.isFinite(Number(row.lat)) && Number.isFinite(Number(row.lng)) ? <GoogleMapsLink lat={Number(row.lat)} lng={Number(row.lng)} /> : null}
                </span>
              ),
            },
            { key: 'wanted', label: w('desk.leads.col.wanted'), cell: wanted },
            { key: 'at', label: w('desk.leads.col.registered'), cell: (row) => day(row.at) },
            {
              key: 'status',
              label: w('desk.leads.col.status'),
              cell: (row) =>
                canWrite && row.status !== 'CONVERTED' ? (
                  <div className="w-40">
                    <select className={control} aria-label={`${w('desk.leads.col.status')} · ${row.name}`} value={row.status} onChange={(event) => void setStatus(row, event.target.value as LeadState)}>
                      {editable.map((value) => (
                        <option key={value} value={value}>{w(`desk.leads.st.${value}`)}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <Badge tone={tones[row.status]}>{w(`desk.leads.st.${row.status}`)}</Badge>
                ),
            },
            {
              key: 'action',
              label: '',
              end: true,
              cell: (row) =>
                row.customerId ? (
                  <Link href={`/customers/${row.customerId}`} className={buttons.link}>{w('desk.leads.view')}</Link>
                ) : canWrite && row.status !== 'CONVERTED' ? (
                  <button type="button" className={buttons.link} onClick={() => setConverting(row)}>{w('desk.leads.convert')}</button>
                ) : null,
            },
          ]}
        />
      </section>
      {converting ? (
        <CustomerForm
          open
          lead={converting}
          onClose={() => setConverting(null)}
          onDone={(_id, name) => {
            setConverting(null);
            setNote(w('desk.form.done', { name }));
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
