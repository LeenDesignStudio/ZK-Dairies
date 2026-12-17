'use client';

import { ChevronLeft, FileText, Send } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Badge, DataTable, Notice, SelectField, area, buttons, control } from '@/components/kit';
import { panel } from '@/components/screen';
import { documentNumber, paymentTone, plainRupees, stateTone, type InvoiceState, type PaymentMethod, type PaymentStatus } from '@/lib/billing';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

type Line = { id: string; date: string | null; item: string; qty: number; unitPrice: number; amount: number };
type Detail = {
  id: string;
  number: number;
  kind: 'INVOICE' | 'CREDIT_NOTE';
  customer: { id: string; name: string; phone: string };
  periodStart: string;
  periodEnd: string;
  issuedAt: string | null;
  state: InvoiceState;
  lines: Line[];
  subtotal: number;
  carryForward: number;
  total: number;
  paid: number;
  left: number;
  creditLimit: number;
  notes: { id: string; number: number; amount: number; reason: string; at: string | null }[];
  payments: { id: string; number: number | null; method: PaymentMethod; amount: number; status: PaymentStatus; at: string }[];
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline gap-2 text-sm ${strong ? 'font-semibold text-[#0E2218]' : 'text-[#4A5A52]'}`}>
      <span>{label}</span>
      <span className="h-px flex-1 border-b border-dashed border-[#E2E9E5]" aria-hidden="true" />
      <span className="tabular-nums text-[#0E2218]">{value}</span>
    </div>
  );
}

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { w, money, day } = useWords();
  const { call } = useSession();
  const canWrite = useCan('billing.write');
  const { data, error, reload } = useLoad<Detail>(`/billing/invoices/${encodeURIComponent(id)}`);
  const { busy, error: failed, setError, act } = useAct();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState('');

  const reasons = useMemo(() => {
    const dates = [...new Set((data?.lines ?? []).flatMap((line) => (line.date ? [line.date] : [])))];
    return [
      ...dates.map((date) => w('desk.inv.reason.missed', { date: day(date, true) })),
      w('desk.inv.reason.quality'),
      w('desk.inv.reason.price'),
      w('desk.inv.reason.goodwill'),
    ];
  }, [data, w, day]);

  if (!data) {
    return error ? <Notice tone="danger">{error}</Notice> : null;
  }
  const number = documentNumber(data.kind, data.number);
  const chosenReason = reason || reasons[0] || '';
  const paisa = rupeesToPaisa(amount);
  const amountOk = paisa !== null && paisa > 0 && paisa <= data.creditLimit;
  const credited = data.notes.reduce((sum, row) => sum + row.amount, 0);
  const owed = Math.max(0, data.total - credited - data.paid);
  const linePrice = data.lines.find((line) => line.unitPrice > 0)?.unitPrice ?? 0;

  const send = async () => {
    setDone('');
    if (await act('POST', `/billing/invoices/${data.id}/send`)) {
      setDone(w('desk.inv.sent'));
    }
  };
  const pdf = async () => {
    setError('');
    const response = await call(`/billing/invoices/${data.id}/pdf`).catch(() => null);
    if (!response?.ok) {
      setError(w('desk.inv.pdf'));
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `${number}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const issue = async () => {
    if (paisa === null) {
      return;
    }
    const text = note.trim() ? `${chosenReason} · ${note.trim()}` : chosenReason;
    const saved = await act<{ number: number; told: boolean }>('POST', '/billing/credit-notes', { invoiceId: data.id, amount: paisa, reason: text.slice(0, 200) });
    if (saved) {
      const label = documentNumber('CREDIT_NOTE', saved.number);
      setDone(saved.told ? w('desk.inv.issued', { number: label }) : w('desk.inv.issuedNotTold', { number: label }));
      setAmount('');
      setNote('');
      await reload();
    }
  };
  const lead = data.issuedAt
    ? w('desk.inv.lead', { from: day(data.periodStart), to: day(data.periodEnd), issued: day(data.issuedAt, true) })
    : w('desk.inv.leadDraft', { from: day(data.periodStart), to: day(data.periodEnd) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/billing" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#00803A]">
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            {w('desk.inv.back')}
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-[#0E2218]">{w('desk.inv.title', { number, name: data.customer.name })}</h1>
            <Badge tone={stateTone[data.state]}>{w(`desk.state.${data.state}`)}</Badge>
          </div>
          <p className="mt-1 text-sm text-[#4A5A52]">{lead}</p>
        </div>
        <div className="flex gap-2">
          {canWrite && data.issuedAt ? (
            <button type="button" className={buttons.secondary} disabled={busy} onClick={() => void send()}>
              <Send className="size-4" aria-hidden="true" />
              {w('desk.inv.send')}
            </button>
          ) : null}
          <button type="button" className={buttons.secondary} onClick={() => void pdf()}>
            <FileText className="size-4" aria-hidden="true" />
            {w('desk.inv.pdf')}
          </button>
          {canWrite && data.kind === 'INVOICE' && owed > 0 ? (
            <Link href={`/billing?pay=${encodeURIComponent(data.customer.id)}&invoice=${encodeURIComponent(data.id)}`} className={buttons.primary}>{w('desk.inv.record')}</Link>
          ) : null}
        </div>
      </div>
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <section className={panel}>
            <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.inv.lines')}</h2>
            <DataTable
              rows={data.lines}
              rowKey={(line) => line.id}
              empty={w('desk.inv.noLines')}
              columns={[
                { key: 'date', label: w('desk.inv.date'), cell: (line) => (line.date ? day(line.date, true) : '—') },
                { key: 'item', label: w('desk.inv.item'), cell: (line) => line.item },
                { key: 'qty', label: w('desk.inv.qty'), end: true, cell: (line) => line.qty },
                { key: 'price', label: w('desk.inv.price'), end: true, cell: (line) => plainRupees(line.unitPrice) },
                { key: 'amount', label: w('desk.inv.amount'), end: true, cell: (line) => plainRupees(line.amount) },
              ]}
            />
            <div className="mt-3 space-y-2 border-t border-[#E2E9E5] pt-3">
              <Row label={w('desk.inv.subtotal')} value={money(data.subtotal)} />
              <Row label={w('desk.inv.forward')} value={money(data.carryForward)} />
              <Row label={w('desk.inv.total')} value={money(data.total)} strong />
              {credited > 0 ? <Row label={w('desk.inv.notes')} value={`− ${money(credited)}`} /> : null}
              {data.paid > 0 ? <Row label={w('desk.inv.paid')} value={`− ${money(data.paid)}`} /> : null}
              {credited > 0 || data.paid > 0 ? <Row label={w('desk.inv.left')} value={money(owed)} strong /> : null}
            </div>
          </section>
          <section className={panel}>
            <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.inv.payments')}</h2>
            <DataTable
              rows={data.payments}
              rowKey={(row) => row.id}
              empty={w('desk.inv.noPayments')}
              columns={[
                { key: 'at', label: w('desk.inv.date'), cell: (row) => day(row.at, true) },
                { key: 'method', label: w('desk.inv.method'), cell: (row) => w(`desk.method.${row.method}`) },
                { key: 'status', label: '', cell: (row) => <Badge tone={paymentTone[row.status]}>{w(`desk.pay.${row.status}`)}</Badge> },
                { key: 'amount', label: w('desk.inv.amount'), end: true, cell: (row) => plainRupees(row.amount) },
              ]}
            />
          </section>
          {data.notes.length > 0 ? (
            <section className={panel}>
              <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('desk.inv.notes')}</h2>
              <DataTable
                rows={data.notes}
                rowKey={(row) => row.id}
                empty=""
                columns={[
                  { key: 'number', label: '#', cell: (row) => documentNumber('CREDIT_NOTE', row.number) },
                  { key: 'reason', label: w('desk.inv.reason'), cell: (row) => row.reason },
                  { key: 'at', label: w('desk.inv.date'), cell: (row) => (row.at ? day(row.at, true) : '—') },
                  { key: 'amount', label: w('desk.inv.amount'), end: true, cell: (row) => plainRupees(row.amount) },
                ]}
              />
            </section>
          ) : null}
        </div>
        {canWrite && data.kind === 'INVOICE' && data.issuedAt ? (
          <section className={`${panel} space-y-4`}>
            <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.inv.credit')}</h2>
            {data.creditLimit > 0 ? (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.inv.creditAmount')}</span>
                  <input className={control} inputMode="decimal" placeholder={linePrice ? plainRupees(linePrice) : ''} value={amount} aria-invalid={amount !== '' && !amountOk} onChange={(event) => setAmount(event.target.value)} />
                  <span className="mt-1 block text-xs text-[#4A5A52]">{w('desk.inv.creditMax', { amount: money(data.creditLimit) })}</span>
                </label>
                <SelectField label={w('desk.inv.reason')} value={chosenReason} onChange={(event) => setReason(event.target.value)} options={reasons.map((text) => ({ value: text, label: text }))} />
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.inv.note')}</span>
                  <textarea className={area} maxLength={140} placeholder={w('desk.inv.notePlaceholder')} value={note} onChange={(event) => setNote(event.target.value)} />
                </label>
                <button type="button" className={`${buttons.primary} h-11 w-full justify-center`} disabled={busy || !amountOk} onClick={() => void issue()}>{w('desk.inv.issue')}</button>
                <p className="text-xs text-[#4A5A52]">{w('desk.inv.issueHint')}</p>
              </>
            ) : (
              <p className="text-sm text-[#4A5A52]">{w('desk.inv.creditNone')}</p>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
