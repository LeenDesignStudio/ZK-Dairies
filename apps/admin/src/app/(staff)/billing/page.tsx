'use client';

import { FileText, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { CreditDrawer, PaymentDrawer, RunDrawer } from '@/components/billing-drawers';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Notice, SearchBox, Segmented, TextField, buttons, control } from '@/components/kit';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { documentNumber, plainRupees, stateTone, type InvoiceState, type PaymentMethod } from '@/lib/billing';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

type Stats = { period: { start: string; end: string } | null; invoiced: number; invoices: number; collected: number; cash: number; transfer: number; outstanding: number; overdue: number };
type Proof = { id: string; number: number | null; customerId: string; name: string; invoice: number | null; invoiceId: string | null; amount: number; method: PaymentMethod; reference: string; proof: boolean; at: string };
type Adjustment = { id: string; customerId: string; name: string; type: 'CREDIT' | 'DEBIT'; amount: number; reason: string; approved: boolean };
type Board = {
  stats: Stats;
  proofs: Proof[];
  schedule: { weekday: number; hour: number; reminderDays: number[] };
  adjustments: Adjustment[];
  collections: { id: string; rider: string; date: string; amount: number }[];
  statements: { id: string; name: string; periodStart: string; periodEnd: string; total: number }[];
  riders: { id: string; name: string }[];
  customers: { id: string; name: string; billingMode?: 'INVOICE' | 'WALLET' }[];
};
type Filter = 'ALL' | 'UNPAID' | 'OVERDUE' | 'PAID';
type Row = { id: string; number: number; kind: string; customerId: string; name: string; periodStart: string; periodEnd: string; total: number; paid: number; delivered: { unit: string; qty: number }[]; methods: PaymentMethod[]; state: InvoiceState; overdueDays: number };
type Page = { rows: Row[]; total: number; page: number; size: number };

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function BillingScreen() {
  const { w, money, number, day, when } = useWords();
  const { call } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const canWrite = useCan('billing.write');
  const board = useLoad<Board>('/billing');
  const { busy, error: failed, setError, act } = useAct();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [week, setWeek] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const [note, setNote] = useState('');
  const [drawer, setDrawer] = useState<'pay' | 'credit' | 'run' | null>(params.get('pay') ? 'pay' : null);
  const [rejecting, setRejecting] = useState<Proof | null>(null);
  const [reason, setReason] = useState('');

  const stats = board.data?.stats;
  const lastWeek = stats?.period?.start ?? null;
  const chosenWeek = week ?? lastWeek ?? '';
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => setPageNo(1), [filter, chosenWeek, query]);
  const listPath = board.data ? `/billing/invoices?filter=${filter}&page=${pageNo}${chosenWeek ? `&week=${chosenWeek}` : ''}${query ? `&q=${encodeURIComponent(query)}` : ''}` : null;
  const list = useLoad<Page>(listPath);
  const weeks = useMemo(() => (lastWeek ? Array.from({ length: 8 }, (_, index) => addDays(lastWeek, -7 * index)) : []), [lastWeek]);

  const refresh = async () => {
    await Promise.all([board.reload(), list.reload()]);
  };
  const closeDrawer = () => {
    setDrawer(null);
    if (params.get('pay')) {
      router.replace('/billing');
    }
  };
  const finished = async (text: string) => {
    closeDrawer();
    setNote(text);
    await refresh();
  };
  const approve = async (proof: Proof) => {
    setNote('');
    if (await act('POST', `/billing/payments/${proof.id}/approve`)) {
      setNote(w('desk.bill.approved'));
      await refresh();
    }
  };
  const reject = async () => {
    if (rejecting && (await act('POST', `/billing/payments/${rejecting.id}/reject`, { reason: reason.trim() }))) {
      setNote(w('desk.bill.rejected'));
      setRejecting(null);
      setReason('');
      await refresh();
    }
  };
  const openSlip = async (proof: Proof) => {
    setError('');
    const response = await call(`/billing/payments/${proof.id}/proof`).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { url?: string } | null;
    if (response?.ok && body?.url) {
      window.open(body.url, '_blank', 'noopener');
    } else {
      setError(w('desk.bill.noSlip'));
    }
  };
  const approveAdjustment = async (row: Adjustment) => {
    if (await act('POST', `/billing/adjustments/${row.id}/approve`, {})) {
      await board.reload();
    }
  };
  const remind = async () => {
    const sent = await act<{ reminders: number }>('POST', '/billing/reminders', {});
    if (sent) {
      setNote(w('desk.more.reminded', { count: number(sent.reminders) }));
    }
  };
  const setMode = async (customerId: string, mode: 'INVOICE' | 'WALLET') => {
    const name = board.data?.customers.find((row) => row.id === customerId)?.name ?? '';
    if (await act('POST', '/billing/mode', { customerId, mode })) {
      setNote(w('desk.more.modeSaved', { name, mode: w(`desk.more.mode${mode}`) }));
      await board.reload();
    }
  };

  const schedule = board.data?.schedule;
  const lead = schedule
    ? w('desk.bill.lead', { day: w(`desk.day.${schedule.weekday as 0 | 1 | 2 | 3 | 4 | 5 | 6}`), time: `${String(schedule.hour).padStart(2, '0')}:00` })
    : w('admin.billing.lead');
  const status = (row: Row) => {
    if (row.state === 'PAID') {
      return row.methods.length === 1 ? w('desk.bill.paidVia', { method: w(`desk.method.${row.methods[0] as PaymentMethod}`).toLowerCase() }) : w('desk.state.PAID');
    }
    return row.state === 'OVERDUE' ? w('desk.bill.overdueDays', { count: row.overdueDays }) : w(`desk.state.${row.state}`);
  };
  const delivered = (row: Row) => row.delivered.map((item) => w('desk.bill.unit', { qty: item.qty, unit: item.unit })).join(' + ') || '—';
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.size)) : 1;
  const proofs = board.data?.proofs ?? [];
  const waitingAdjustments = (board.data?.adjustments ?? []).filter((row) => !row.approved);

  return (
    <div className="space-y-5">
      <PageHeader title={w('admin.billing.title')} lead={lead}>
        {canWrite ? (
          <>
            <button type="button" className={buttons.secondary} onClick={() => setDrawer('credit')}>{w('desk.bill.credit')}</button>
            <button type="button" className={buttons.secondary} onClick={() => setDrawer('pay')}>
              <Plus className="size-4" aria-hidden="true" />
              {w('desk.bill.record')}
            </button>
          </>
        ) : null}
        <button type="button" className={buttons.primary} onClick={() => setDrawer('run')}>
          <FileText className="size-4" aria-hidden="true" />
          {w('desk.bill.preview')}
        </button>
      </PageHeader>
      {board.error || failed ? <Notice tone="danger">{board.error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {stats ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label={w('desk.bill.invoiced')} value={money(stats.invoiced)} detail={w('desk.bill.invoicedLine', { count: number(stats.invoices) })} />
          <StatCard
            label={w('desk.bill.collected')}
            value={money(stats.collected)}
            detail={w('desk.bill.collectedLine', { share: share(stats.collected, stats.invoiced), cash: share(stats.cash, stats.collected), transfer: share(stats.transfer, stats.collected) })}
          />
          <StatCard label={w('desk.bill.outstanding')} value={money(stats.outstanding)} detail={w('desk.bill.outstandingLine', { count: number(stats.overdue) })} tone={stats.overdue > 0 ? 'red' : undefined} />
          <StatCard label={w('desk.bill.reminders')} value={w('desk.bill.remindersValue', { days: (schedule?.reminderDays ?? []).join(' · ') })} detail={w('desk.bill.remindersLine')} />
        </div>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
        <section className={panel}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.bill.proofs')}</h2>
            {proofs.length > 0 ? <Badge tone="warning">{w('desk.bill.waiting', { count: proofs.length })}</Badge> : null}
          </div>
          {proofs.length === 0 ? <p className="py-6 text-center text-sm text-[#4A5A52]">{w('desk.bill.noProofs')}</p> : null}
          <ul className="space-y-3">
            {proofs.map((proof) => (
              <li key={proof.id} className="flex gap-3 rounded-xl border border-[#E2E9E5] p-3">
                <button
                  type="button"
                  className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-[#F1F4F2] text-center text-[11px] text-[#4A5A52] hover:bg-[#E2E9E5] disabled:hover:bg-[#F1F4F2]"
                  disabled={!proof.proof}
                  onClick={() => void openSlip(proof)}
                >
                  {proof.proof ? w('desk.bill.slip') : w('desk.bill.noSlip')}
                </button>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-[#0E2218]">
                    {proof.name}
                    {proof.invoice !== null ? ` · ${documentNumber('INVOICE', proof.invoice)}` : ''}
                  </p>
                  <p className="text-xs text-[#4A5A52]">{w('desk.bill.sentAt', { when: when(proof.at) })}</p>
                  <p className="mt-1 text-[13px] text-[#0E2218]">
                    {proof.reference ? w('desk.bill.claimsRef', { amount: money(proof.amount), ref: proof.reference }) : w('desk.bill.claims', { amount: money(proof.amount) })}
                  </p>
                  {canWrite ? (
                    <div className="mt-2 flex gap-2">
                      <button type="button" className={`${buttons.primary} h-8 px-3 text-[13px]`} disabled={busy} onClick={() => void approve(proof)}>{w('desk.bill.approve')}</button>
                      <button type="button" className={`${buttons.dangerOutline} h-8 px-3 text-[13px]`} disabled={busy} onClick={() => setRejecting(proof)}>{w('desk.bill.reject')}</button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className={panel}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#0E2218]">
              {chosenWeek ? w('desk.bill.invoices', { from: day(chosenWeek), to: day(addDays(chosenWeek, 6)) }) : w('desk.bill.invoicesAll')}
            </h2>
            <div className="w-44">
              <select className={control} aria-label={w('desk.bill.allWeeks')} value={chosenWeek} onChange={(event) => setWeek(event.target.value)}>
                <option value="">{w('desk.bill.allWeeks')}</option>
                {weeks.map((start) => <option key={start} value={start}>{`${day(start)} – ${day(addDays(start, 6))}`}</option>)}
              </select>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="w-[340px] max-w-full">
              <Segmented value={filter} onChange={setFilter} options={(['ALL', 'UNPAID', 'OVERDUE', 'PAID'] as const).map((value) => ({ value, label: w(`desk.bill.filter.${value}`) }))} />
            </div>
            <div className="min-w-56 flex-1">
              <SearchBox label={w('desk.bill.search')} value={typed} onChange={setTyped} />
            </div>
          </div>
          {list.error ? <Notice tone="danger">{list.error}</Notice> : null}
          <DataTable
            rows={list.data?.rows ?? []}
            rowKey={(row) => row.id}
            empty={w('desk.bill.noInvoices')}
            onSelect={(row) => router.push(`/billing/${row.id}`)}
            columns={[
              { key: 'invoice', label: w('desk.bill.col.invoice'), cell: (row) => <Link href={`/billing/${row.id}`} className="font-semibold text-[#0E2218] hover:underline">{documentNumber(row.kind, row.number)}</Link> },
              { key: 'customer', label: w('desk.bill.col.customer'), cell: (row) => row.name },
              { key: 'delivered', label: w('desk.bill.col.delivered'), cell: delivered },
              { key: 'amount', label: w('desk.bill.col.amount'), end: true, cell: (row) => plainRupees(row.total) },
              { key: 'paid', label: w('desk.bill.col.paid'), end: true, cell: (row) => plainRupees(row.paid) },
              { key: 'status', label: w('desk.bill.col.status'), cell: (row) => <Badge tone={stateTone[row.state]}>{status(row)}</Badge> },
            ]}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#4A5A52]">
            <span>{w('desk.bill.locked')}</span>
            {pages > 1 ? (
              <span className="flex items-center gap-3">
                <button type="button" className={buttons.link} disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>{w('desk.bill.prev')}</button>
                {w('desk.bill.page', { page: pageNo, pages })}
                <button type="button" className={buttons.link} disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)}>{w('desk.bill.next')}</button>
              </span>
            ) : null}
          </div>
        </section>
      </div>
      {board.data ? (
        <section className={`${panel} space-y-5`}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.more.title')}</h2>
          {waitingAdjustments.length > 0 ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0E2218]">{w('desk.more.adjustments')}</h3>
              <ul className="divide-y divide-[#F1F4F2] text-sm">
                {waitingAdjustments.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                    <span>
                      <span className="font-semibold">{row.name}</span> · {w(row.type === 'CREDIT' ? 'desk.more.creditAdj' : 'desk.more.debitAdj')} {money(row.amount)} · {row.reason}
                    </span>
                    {canWrite ? <button type="button" className={buttons.soft} disabled={busy} onClick={() => void approveAdjustment(row)}>{w('desk.bill.approve')}</button> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="grid gap-5 lg:grid-cols-2">
            {canWrite ? (
              <div>
                <h3 className="text-sm font-semibold text-[#0E2218]">{w('desk.more.remind')}</h3>
                <p className="mt-1 text-xs text-[#4A5A52]">{w('desk.more.remindHint')}</p>
                <button type="button" className={`${buttons.secondary} mt-3`} disabled={busy} onClick={() => void remind()}>{w('desk.more.remind')}</button>
              </div>
            ) : null}
            {canWrite ? <ModePicker customers={board.data.customers} busy={busy} onSave={setMode} /> : null}
          </div>
          {board.data.collections.length > 0 ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0E2218]">{w('desk.more.collections')}</h3>
              <DataTable
                rows={board.data.collections.slice(0, 10)}
                rowKey={(row) => row.id}
                empty=""
                columns={[
                  { key: 'date', label: w('desk.pay.date'), cell: (row) => day(row.date, true) },
                  { key: 'rider', label: w('desk.pay.rider'), cell: (row) => row.rider },
                  { key: 'amount', label: w('desk.bill.col.amount'), end: true, cell: (row) => plainRupees(row.amount) },
                ]}
              />
            </div>
          ) : null}
          {board.data.statements.length > 0 ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#0E2218]">{w('desk.more.statements')}</h3>
              <DataTable
                rows={board.data.statements.slice(0, 10)}
                rowKey={(row) => row.id}
                empty=""
                columns={[
                  { key: 'name', label: w('desk.bill.col.customer'), cell: (row) => row.name },
                  { key: 'week', label: w('desk.pay.date'), cell: (row) => `${day(row.periodStart)} – ${day(row.periodEnd)}` },
                  { key: 'total', label: w('desk.bill.col.amount'), end: true, cell: (row) => plainRupees(row.total) },
                ]}
              />
            </div>
          ) : null}
        </section>
      ) : null}
      <PaymentDrawer
        open={drawer === 'pay'}
        presetCustomer={params.get('pay') ?? undefined}
        presetInvoice={params.get('invoice') ?? undefined}
        riders={board.data?.riders ?? []}
        onClose={closeDrawer}
        onSaved={(text) => void finished(text)}
      />
      <CreditDrawer open={drawer === 'credit'} onClose={closeDrawer} />
      <RunDrawer open={drawer === 'run'} canRun={canWrite} onClose={closeDrawer} onDone={(text) => void finished(text)} />
      {rejecting ? (
        <Dialog
          title={w('desk.bill.rejectTitle')}
          onClose={() => setRejecting(null)}
          footer={
            <>
              <button type="button" className={buttons.secondary} onClick={() => setRejecting(null)}>{w('desk.pay.cancel')}</button>
              <button type="button" className={buttons.danger} disabled={busy || !reason.trim()} onClick={() => void reject()}>{w('desk.bill.reject')}</button>
            </>
          }
        >
          <p className="mb-3 text-sm text-[#4A5A52]">{rejecting.name} · {money(rejecting.amount)}</p>
          <TextField label={w('desk.bill.rejectReason')} placeholder={w('desk.bill.rejectPlaceholder')} maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Dialog>
      ) : null}
    </div>
  );
}

function ModePicker({ customers, busy, onSave }: { customers: Board['customers']; busy: boolean; onSave: (id: string, mode: 'INVOICE' | 'WALLET') => Promise<void> }) {
  const { w } = useWords();
  const [id, setId] = useState('');
  const current = customers.find((row) => row.id === id);
  return (
    <div>
      <h3 className="text-sm font-semibold text-[#0E2218]">{w('desk.more.mode')}</h3>
      <p className="mt-1 text-xs text-[#4A5A52]">{w('desk.more.modeHint')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <div className="w-56">
          <select className={control} aria-label={w('desk.pay.customer')} value={id} onChange={(event) => setId(event.target.value)}>
            <option value="">{w('desk.pay.customer')}</option>
            {customers.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </div>
        {current ? (
          <div className="w-60">
            <Segmented
              value={current.billingMode ?? 'WALLET'}
              onChange={(mode) => void (!busy && onSave(current.id, mode))}
              options={[
                { value: 'INVOICE', label: w('desk.more.modeINVOICE') },
                { value: 'WALLET', label: w('desk.more.modeWALLET') },
              ]}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense>
      <BillingScreen />
    </Suspense>
  );
}
