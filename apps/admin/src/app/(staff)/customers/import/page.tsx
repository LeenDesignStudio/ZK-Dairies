'use client';

import { Download, FileSpreadsheet } from 'lucide-react';
import { useRef, useState } from 'react';
import { CustomersTabs } from '@/components/customers-tabs';
import { DataTable, Notice, buttons } from '@/components/kit';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { csvOf, saveFile, useAct, useCan, useWords } from '@/lib/page';

type Issue = { row: number; phone: string; message: string };
type Report = { dryRun: boolean; created: number; ready: { row: number; name: string; phone: string; zone: string; product: string }[]; errors: Issue[]; existing: Issue[]; errorReport: string };
type Picked = { name: string; size: number; at: Date; csv: string; rows: number };

const COLUMNS = ['name', 'phone', 'address', 'lat', 'lng', 'product', 'qty', 'slot', 'startDate'];

function sizeText(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`;
}

export default function ImportPage() {
  const { w, number, clock } = useWords();
  const canImport = useCan('users.write');
  const { busy, error, setError, act } = useAct();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Picked | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [done, setDone] = useState('');

  const check = async (picked: Picked) => {
    setReport(null);
    setDone('');
    const result = await act<Report>('POST', '/customers/import', { csv: picked.csv, dryRun: true });
    if (result) {
      setReport(result);
    }
  };
  const choose = async (chosen: File | undefined) => {
    if (!chosen) {
      return;
    }
    const csv = await chosen.text();
    const picked = { name: chosen.name, size: chosen.size, at: new Date(), csv, rows: Math.max(0, csv.trim().split(/\r?\n/).length - 1) };
    setFile(picked);
    setError('');
    await check(picked);
  };
  const run = async () => {
    if (!file) {
      return;
    }
    const result = await act<Report>('POST', '/customers/import', { csv: file.csv, dryRun: false });
    if (result) {
      setReport(result);
      setDone(w('desk.imp.done', { count: number(result.created) }));
    }
  };
  const template = () =>
    saveFile('customers-template.csv', csvOf([COLUMNS, ['Ayesha Khan', '03001234567', 'House 42, Street 7, DHA Phase 5', '31.4697', '74.4093', '1L', '2', 'MORNING', '2027-01-04']]));
  const problems = [...(report?.errors ?? []), ...(report?.existing ?? [])].sort((a, b) => a.row - b.row);
  const step = report ? 2 : 1;

  return (
    <div className="space-y-5">
      <PageHeader title={w('desk.cust.title')} lead={w('desk.cust.importLead')}>
        <button type="button" className={buttons.secondary} onClick={template}>
          <Download className="size-4" aria-hidden="true" />
          {w('desk.imp.template')}
        </button>
      </PageHeader>
      <CustomersTabs active="/customers/import" />
      <ol className="flex gap-2 text-sm font-semibold">
        {(['desk.imp.step1', 'desk.imp.step2'] as const).map((key, index) => (
          <li key={key} className={`rounded-full px-3 py-1.5 ${index + 1 === step ? 'bg-[#00803A] text-white' : 'bg-[#E8F3EC] text-[#0A4026]'}`} aria-current={index + 1 === step ? 'step' : undefined}>
            {w(key)}
          </li>
        ))}
      </ol>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      {report ? (
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard label={w('desk.imp.ready')} value={number(report.dryRun ? report.ready.length : report.created)} detail={w('desk.imp.readyHint')} tone="green" />
          <StatCard label={w('desk.imp.errors')} value={number(report.errors.length)} detail={w('desk.imp.errorsHint')} tone={report.errors.length > 0 ? 'red' : undefined} />
          <StatCard label={w('desk.imp.existing')} value={number(report.existing.length)} detail={w('desk.imp.existingHint')} />
        </div>
      ) : null}
      <section className={panel}>
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label={w('desk.imp.choose')} onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
        {file ? (
          <div className="flex flex-wrap items-center gap-4">
            <FileSpreadsheet className="size-8 text-[#00803A]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#0E2218]">{file.name}</p>
              <p className="text-sm text-[#4A5A52]">{w('desk.imp.fileLine', { rows: number(file.rows), size: sizeText(file.size), time: clock(file.at.toISOString()) })}</p>
            </div>
            <button type="button" className={buttons.secondary} disabled={busy} onClick={() => input.current?.click()}>{w('desk.imp.replace')}</button>
            <button type="button" className={buttons.secondary} disabled={busy} onClick={() => void check(file)}>{w('desk.imp.check')}</button>
          </div>
        ) : (
          <button type="button" className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[#CCD6D0] px-6 py-10 text-center hover:border-[#00803A]" onClick={() => input.current?.click()}>
            <FileSpreadsheet className="size-8 text-[#00803A]" aria-hidden="true" />
            <span className="font-semibold text-[#0E2218]">{w('desk.imp.choose')}</span>
            <span className="text-sm text-[#4A5A52]">{w('desk.imp.chooseHint', { columns: COLUMNS.join(', ') })}</span>
          </button>
        )}
        {report ? (
          <div className="mt-5">
            {problems.length > 0 ? (
              <DataTable
                rows={problems}
                rowKey={(row) => `${row.row}-${row.message}`}
                empty=""
                columns={[
                  { key: 'row', label: w('desk.imp.col.row'), cell: (row) => row.row },
                  { key: 'phone', label: w('desk.imp.col.phone'), cell: (row) => <span dir="ltr">{row.phone || '—'}</span> },
                  { key: 'problem', label: w('desk.imp.col.problem'), cell: (row) => row.message },
                ]}
              />
            ) : (
              <Notice tone="success">{w('desk.imp.noProblems')}</Notice>
            )}
            {report.dryRun && report.ready.length > 0 ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-[#0E2218]">{w('desk.imp.readyList')} · {number(report.ready.length)}</summary>
                <div className="mt-2">
                  <DataTable
                    rows={report.ready}
                    rowKey={(row) => String(row.row)}
                    empty=""
                    columns={[
                      { key: 'row', label: w('desk.imp.col.row'), cell: (row) => row.row },
                      { key: 'name', label: w('desk.imp.col.name'), cell: (row) => row.name },
                      { key: 'zone', label: w('desk.imp.col.zone'), cell: (row) => row.zone },
                      { key: 'product', label: w('desk.imp.col.product'), cell: (row) => row.product },
                    ]}
                  />
                </div>
              </details>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              {report.errorReport ? (
                <button type="button" className={buttons.secondary} onClick={() => saveFile('import-errors.csv', report.errorReport)}>{w('desk.imp.errorReport')}</button>
              ) : null}
              {canImport && report.dryRun ? (
                <button type="button" className={buttons.primary} disabled={busy || report.ready.length === 0} onClick={() => void run()}>
                  {w('desk.imp.run', { count: number(report.ready.length) })}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
