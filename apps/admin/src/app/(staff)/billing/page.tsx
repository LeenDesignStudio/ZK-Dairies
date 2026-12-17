'use client';

import type { MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
import { Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { rupeesToPaisa } from '@/lib/money';
import { useEffect, useState, type FormEvent } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Invoice = {
  id: string;
  customerId?: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  total: number;
  kind: string;
  carryForward: number;
  status?: string;
  delivered?: { unit: string; qty: number }[];
  paid?: number;
  methods?: string[];
  pending?: boolean;
};

type Adjustment = {
  id: string;
  name: string;
  type: string;
  amount: number;
  reason: string;
  approved: boolean;
};

type Payment = {
  id: string;
  name: string;
  method: string;
  amount: number;
  status: string;
  rider: string;
  reference?: string;
  at?: string;
  proof?: boolean;
  invoiceId?: string | null;
};

type Collection = { id: string; rider: string; date: string; amount: number };

type Board = {
  invoices: Invoice[];
  adjustments: Adjustment[];
  customers: { id: string; name: string; phone?: string; billingMode?: 'INVOICE' | 'WALLET' }[];
  statements?: { id: string; name: string; periodStart: string; periodEnd: string; total: number }[];
  payments: Payment[];
  collections: Collection[];
  riders: { id: string; name: string }[];
  schedule?: { weekday: number; hour: number; reminderDays: number[] };
};

type FormName = 'run' | 'payment' | 'credit' | 'remind' | 'mode';
type FilterName = 'all' | 'unpaid' | 'overdue' | 'paid';

const inputClass = 'mt-1 h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

export default function BillingPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('2026-12-14');
  const [remindDate, setRemindDate] = useState('2026-12-07');
  const [method, setMethod] = useState('CASH');
  const [customerId, setCustomerId] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [applyTo, setApplyTo] = useState('auto');
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<FormName | null>(null);
  const [filter, setFilter] = useState<FilterName>('all');
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

  useEffect(() => {
    void (async () => {
      const response = await call('/billing');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setBoard(body as Board);
    })();
  }, [call, locale, reload]);

  async function send(path: string, payload: unknown): Promise<boolean> {
    setError('');
    const response = await call(path, { method: 'POST', body: JSON.stringify(payload) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return false;
    }
    setOpen(null);
    setReload((value) => value + 1);
    return true;
  }

  async function onPayment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('proof');
    let proofBase64: string | undefined;
    let contentType: string | undefined;
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      proofBase64 = btoa(binary);
      contentType = file.type || 'application/octet-stream';
    }
    const payload: {
      customerId: string;
      method: string;
      amount: number;
      riderId?: string;
      date?: string;
      reference?: string;
      proofBase64?: string;
      contentType?: string;
      invoiceId?: string;
    } = {
      customerId: String(data.get('customerId')),
      method: String(data.get('method')),
      amount: 0,
    };
    const paisa = rupeesToPaisa(String(data.get('amount') ?? ''));
    if (paisa === null || paisa <= 0) {
      setError(t('admin.billing.amountInvalid'));
      return;
    }
    payload.amount = paisa;
    const riderId = String(data.get('riderId') ?? '');
    const paidOn = String(data.get('date') ?? '');
    const reference = String(data.get('reference') ?? '');
    const chosen = String(data.get('applyTo') ?? '');
    if (chosen && chosen !== 'auto') {
      payload.invoiceId = chosen;
    }
    if (riderId) {
      payload.riderId = riderId;
    }
    if (paidOn) {
      payload.date = paidOn;
    }
    if (reference) {
      payload.reference = reference;
    }
    if (proofBase64 && contentType) {
      payload.proofBase64 = proofBase64;
      payload.contentType = contentType;
    }
    const ok = await send('/billing/payments', payload);
    if (ok) {
      form.reset();
      setMethod('CASH');
      setApplyTo('auto');
    }
  }

  function toggle(name: FormName): void {
    const next = open === name ? null : name;
    setOpen(next);
    if (next === 'payment') {
      const first = board?.customers[0];
      setCustomerId(first?.id ?? '');
      setCustomerQuery(first ? customerLabel(first) : '');
      setApplyTo('auto');
      setMethod('CASH');
    }
  }

  const today = karachiToday();
  const schedule = board?.schedule ?? { weekday: 1, hour: 6, reminderDays: [2, 5, 7] };
  const runOn = nextRun(schedule.weekday, schedule.hour, today, karachiHour(new Date()));
  const week = previousWeek(today);
  const invoices = (board?.invoices ?? []).filter((invoice) => invoice.kind === 'INVOICE' && invoice.status !== 'VOID');
  const lastWeek = invoices.filter((invoice) => invoice.periodStart === week.start && invoice.periodEnd === week.end);
  const invoiced = lastWeek.reduce((sum, invoice) => sum + invoice.total, 0);
  const confirmed = (board?.payments ?? []).filter((payment) => payment.status === 'CONFIRMED');
  const collected = confirmed.reduce((sum, payment) => sum + payment.amount, 0);
  const cash = confirmed.filter((payment) => payment.method === 'CASH').reduce((sum, payment) => sum + payment.amount, 0);
  const transfer = confirmed.filter((payment) => payment.method === 'BANK_TRANSFER').reduce((sum, payment) => sum + payment.amount, 0);
  const openInvoices = invoices.filter((invoice) => owed(invoice) > 0);
  const outstanding = openInvoices.reduce((sum, invoice) => sum + owed(invoice), 0);
  const overdueCount = openInvoices.filter((invoice) => daysAfter(invoice.periodEnd, today) >= 7).length;
  const proofs = (board?.payments ?? []).filter((payment) => payment.status === 'PENDING');
  const visible = invoices.filter((invoice) => matches(invoice, filter, today));
  const period = periodOf(visible, locale);
  const count = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB');
  const matchesCustomer = (board?.customers ?? []).filter((customer) => {
    const haystack = `${customer.name} ${customer.phone ?? ''}`.toLowerCase();
    return customerQuery.trim().length === 0 || haystack.includes(customerQuery.trim().toLowerCase());
  });
  const customerInvoices = invoices
    .filter((invoice) => invoice.customerId === customerId && owed(invoice) > 0)
    .sort((left, right) => left.periodStart.localeCompare(right.periodStart));

  async function openPdf(invoiceId: string): Promise<void> {
    const response = await call(`/billing/invoices/${invoiceId}/pdf`);
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.billing.title')}</h1>
          <p className={screenLead}>
            {t('admin.billing.lead')} · {t('admin.billing.nextRun')} {dayLabel(runOn, locale, true)}, {runClock(schedule.hour, locale)}
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={() => toggle('credit')}>
              {t('admin.billing.creditNote')}
            </Button>
            <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={() => toggle('payment')}>
              <Plus aria-hidden="true" />
              {t('admin.billing.recordPayment')}
            </Button>
            <Button className="h-10 rounded-xl" onClick={() => toggle('run')}>
              {t('admin.billing.run')}
            </Button>
          </div>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {canWrite && open === 'run' ? (
        <form
          className={`flex flex-wrap items-end gap-3 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void send('/billing/run', { date });
          }}
        >
          <label className="text-sm text-[#4A5A52]">
            {t('admin.billing.date')}
            <input className={inputClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <Button type="submit">{t('admin.billing.run')}</Button>
        </form>
      ) : null}
      {canWrite && open === 'remind' ? (
        <form
          className={`flex flex-wrap items-end gap-3 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void send('/billing/reminders', { date: remindDate });
          }}
        >
          <label className="text-sm text-[#4A5A52]">
            {t('admin.billing.reminderDate')}
            <input className={inputClass} type="date" value={remindDate} onChange={(event) => setRemindDate(event.target.value)} required />
          </label>
          <Button type="submit">{t('admin.billing.reminders')}</Button>
        </form>
      ) : null}
      {canWrite && board && open === 'mode' ? (
        <form
          className={`flex flex-wrap items-end gap-3 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void send('/billing/mode', { customerId: String(form.get('customerId')), mode: String(form.get('mode')) });
          }}
        >
          <label className="text-sm text-[#4A5A52]">
            {t('admin.billing.mode')}
            <select name="customerId" className={inputClass} defaultValue={board.customers[0]?.id ?? ''}>
              {board.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · {customer.billingMode === 'WALLET' ? t('admin.billing.walletMode') : t('admin.billing.invoiceMode')}
                </option>
              ))}
            </select>
          </label>
          <select name="mode" className={inputClass}>
            <option value="INVOICE">{t('admin.billing.invoiceMode')}</option>
            <option value="WALLET">{t('admin.billing.walletMode')}</option>
          </select>
          <Button type="submit">{t('admin.ops.save')}</Button>
        </form>
      ) : null}
      {canWrite && board && open === 'payment' ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0E2218]/40 p-4 sm:items-center" onClick={() => setOpen(null)}>
          <form className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void onPayment(event)}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-[#0E2218]">{t('admin.billing.recordPayment')}</h2>
              <button type="button" className="rounded-lg p-1 text-[#4A5A52]" aria-label={t('admin.billing.cancel')} onClick={() => setOpen(null)}>
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <input type="hidden" name="customerId" value={customerId} />
            <label className="mt-4 block text-sm font-medium text-[#0E2218]">
              {t('admin.billing.customer')}
              <span className="relative mt-1 block">
                <input
                  className="h-11 w-full rounded-xl border border-[#E2E9E5] bg-white pe-10 ps-3 text-sm"
                  value={customerQuery}
                  onChange={(event) => {
                    const value = event.target.value;
                    setCustomerQuery(value);
                    const exact = board.customers.find((customer) => customerLabel(customer) === value);
                    setCustomerId(exact?.id ?? '');
                    setApplyTo('auto');
                  }}
                  required
                />
                <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-[#4A5A52]" aria-hidden="true" />
              </span>
            </label>
            {customerQuery.trim().length > 0 && !board.customers.some((customer) => customerLabel(customer) === customerQuery) ? (
              <ul className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-[#E2E9E5] bg-white">
                {matchesCustomer.slice(0, 8).map((customer) => (
                  <li key={customer.id}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-start text-sm hover:bg-[#F6F8F7]"
                      onClick={() => {
                        setCustomerId(customer.id);
                        setCustomerQuery(customerLabel(customer));
                        setApplyTo('auto');
                      }}
                    >
                      {customerLabel(customer)}
                    </button>
                  </li>
                ))}
                {matchesCustomer.length === 0 ? <li className="px-3 py-2 text-sm text-[#4A5A52]">{t('admin.billing.noCustomer')}</li> : null}
              </ul>
            ) : null}
            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-[#0E2218]">{t('admin.billing.applyTo')}</legend>
              <div className="mt-2 flex flex-col gap-2">
                {customerInvoices.map((invoice) => (
                  <label key={invoice.id} className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-sm ${applyTo === invoice.id ? 'border-[#00803A] bg-[#F3FBF6]' : 'border-[#E2E9E5]'}`}>
                    <input className="accent-[#00803A]" type="radio" name="applyTo" value={invoice.id} checked={applyTo === invoice.id} onChange={() => setApplyTo(invoice.id)} />
                    <span className="font-medium text-[#0E2218]">
                      {mark(invoice.id)} · {money(owed(invoice))} {t('admin.billing.left')}
                    </span>
                  </label>
                ))}
                <label className={`flex items-start gap-3 rounded-xl border px-3 py-3 text-sm ${applyTo === 'auto' ? 'border-[#00803A] bg-[#F3FBF6]' : 'border-[#E2E9E5]'}`}>
                  <input className="mt-1 accent-[#00803A]" type="radio" name="applyTo" value="auto" checked={applyTo === 'auto'} onChange={() => setApplyTo('auto')} />
                  <span>
                    <span className="block font-medium text-[#0E2218]">{t('admin.billing.oldestFirst')}</span>
                    <span className="block text-xs text-[#4A5A52]">{t('admin.billing.automatic')}</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-[#0E2218]">
                {t('admin.billing.amountPkr')}
                <input name="amount" className={inputClass} inputMode="decimal" required />
              </label>
              <label className="text-sm font-medium text-[#0E2218]">
                {t('admin.billing.paidOn')}
                <input name="date" className={inputClass} type="date" required defaultValue={today} />
              </label>
            </div>
            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-[#0E2218]">{t('admin.billing.method')}</legend>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[#F4F7F5] p-1">
                {([
                  ['CASH', 'admin.billing.cashToRider'],
                  ['BANK_TRANSFER', 'admin.billing.bank'],
                  ['OTHER', 'admin.billing.other'],
                ] as const).map(([value, key]) => (
                  <button
                    key={value}
                    type="button"
                    className={`rounded-lg px-2 py-2 text-sm ${method === value ? 'bg-white font-medium text-[#0E2218] shadow-sm' : 'text-[#4A5A52]'}`}
                    onClick={() => setMethod(value)}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
              <input type="hidden" name="method" value={method} />
            </fieldset>
            {method === 'CASH' ? (
              <label className="mt-4 block text-sm font-medium text-[#0E2218]">
                {t('admin.billing.collectedBy')}
                <select name="riderId" className={inputClass} required defaultValue={board.riders[0]?.id ?? ''}>
                  {board.riders.map((rider) => (
                    <option key={rider.id} value={rider.id}>{rider.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {method === 'BANK_TRANSFER' ? (
              <label className="mt-4 block text-sm font-medium text-[#0E2218]">
                {t('admin.billing.proof')}
                <input name="proof" className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
              </label>
            ) : null}
            <label className="mt-4 block text-sm font-medium text-[#0E2218]">
              {t('admin.billing.noteOptional')}
              <input name="reference" className={inputClass} />
            </label>
            <div className="mt-5 flex items-center justify-between gap-3">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setOpen(null)}>
                {t('admin.billing.cancel')}
              </Button>
              <Button type="submit" className="rounded-xl" disabled={customerId.length === 0}>{t('admin.billing.savePayment')}</Button>
            </div>
          </form>
        </div>
      ) : null}
      {canWrite && board && open === 'credit' ? (
        <form
          className={`grid gap-3 sm:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void send('/billing/credit-notes', {
              invoiceId: String(data.get('invoiceId')),
              amount: Number(data.get('amount')),
              reason: String(data.get('reason')),
            });
          }}
        >
          <h2 className="font-medium sm:col-span-2">{t('admin.billing.creditNote')}</h2>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.billing.customer')}
            <select name="invoiceId" className={inputClass} required defaultValue={board.invoices.find((row) => row.kind === 'INVOICE')?.id ?? ''}>
              {board.invoices.filter((row) => row.kind === 'INVOICE').map((invoice) => (
                <option key={invoice.id} value={invoice.id}>{invoice.name} {invoice.periodStart}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.billing.amount')}
            <input name="amount" className={inputClass} type="number" min={1} required />
          </label>
          <label className="text-sm text-[#4A5A52] sm:col-span-2">
            {t('admin.billing.reason')}
            <input name="reason" className={inputClass} required />
          </label>
          <div>
            <Button type="submit">{t('admin.billing.save')}</Button>
          </div>
        </form>
      ) : null}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))]">
        <Metric label={t('admin.billing.invoicedWeek')} value={money(invoiced)} detail={`${count.format(lastWeek.length)} ${t('admin.billing.invoiceCount')}`} />
        <Metric
          label={t('admin.billing.collected')}
          value={money(collected)}
          tone={collected > 0 ? 'green' : undefined}
          detail={collected > 0 ? `${share(cash, collected)}% ${t('admin.billing.cash').toLowerCase()} · ${share(transfer, collected)}% ${t('admin.billing.bank').toLowerCase()}` : undefined}
        />
        <Metric
          label={t('admin.billing.outstanding')}
          value={money(outstanding)}
          tone={outstanding > 0 ? 'warm' : undefined}
          detail={`${count.format(overdueCount)} ${t('admin.billing.overdueLine')}`}
        />
        <article className="rounded-2xl border border-[#E2E9E5] bg-white px-4 py-3">
          <p className="text-sm text-[#4A5A52]">{t('admin.billing.reminderCard')}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-[#0E2218]">
            {t('admin.billing.day')} {schedule.reminderDays.join(' · ')}
          </p>
          <p className="mt-1 text-xs text-[#4A5A52]">{t('admin.billing.stopPaid')}</p>
          {canWrite ? (
            <button type="button" className="mt-2 text-xs font-medium text-[#00803A]" onClick={() => toggle('remind')}>
              {t('admin.billing.reminders')}
            </button>
          ) : null}
        </article>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
        <section className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.billing.proofs')}</h2>
            <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-medium text-[#B45309]">
              {count.format(proofs.length)} {t('admin.billing.waiting')}
            </span>
          </div>
          {proofs.length === 0 ? <p className="mt-4 text-sm text-[#4A5A52]">{t('admin.billing.emptyProofs')}</p> : null}
          <div className="mt-3 flex flex-col gap-3">
            {proofs.map((payment) => (
              <article key={payment.id} className="rounded-xl border border-[#E2E9E5] p-3">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#EAF5EE] text-center text-[10px] font-medium leading-tight text-[#00803A]">
                    {payment.proof ? t('admin.billing.bankSlip') : t(methodKey(payment.method))}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-[#0E2218]">
                      {payment.name}
                      {payment.invoiceId ? ` · ${mark(payment.invoiceId)}` : ''}
                    </span>
                    <span className="block text-xs text-[#4A5A52]">
                      {payment.at ? clock(payment.at, locale) : t('admin.billing.dash')}
                    </span>
                    <span className="mt-1 block text-xs text-[#4A5A52]">
                      {t('admin.billing.claims')} {money(payment.amount)}
                      {payment.reference ? ` · ${payment.reference}` : ''}
                    </span>
                  </span>
                </div>
              </article>
            ))}
          </div>
          {(board?.adjustments ?? []).some((row) => !row.approved) ? (
            <div className="mt-4 border-t border-[#E2E9E5] pt-3">
              <h3 className="text-sm font-medium text-[#0E2218]">{t('admin.billing.adjustment')}</h3>
              {board?.adjustments.filter((row) => !row.approved).map((row) => (
                <p key={row.id} className="mt-2 text-sm text-[#4A5A52]">
                  {row.name}: {row.type === 'CREDIT' ? t('admin.billing.credit') : t('admin.billing.debit')} {money(row.amount)} · {row.reason}
                  {canWrite ? (
                    <Button className="ms-2" type="button" onClick={() => void send(`/billing/adjustments/${row.id}/approve`, {})}>
                      {t('admin.billing.approve')}
                    </Button>
                  ) : null}
                </p>
              ))}
            </div>
          ) : null}
        </section>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#0E2218]">
              {t('admin.billing.invoicesHeading')}
              {period ? ` · ${t('admin.billing.weekOf')} ${period}` : ''}
            </h2>
            <div className="flex rounded-xl bg-[#E8EEEA] p-1">
              {(['all', 'unpaid', 'overdue', 'paid'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={`rounded-lg px-3 py-1 text-sm ${filter === value ? 'bg-white font-medium text-[#0E2218] shadow-sm' : 'text-[#4A5A52]'}`}
                >
                  {t(filterKey(value))}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#4A5A52]">
                  <th className="pb-2 font-medium">{t('admin.billing.invoice')}</th>
                  <th className="pb-2 font-medium">{t('admin.billing.customer')}</th>
                  <th className="pb-2 font-medium">{t('admin.billing.delivered')}</th>
                  <th className="pb-2 font-medium">{t('admin.billing.total')}</th>
                  <th className="pb-2 font-medium">{t('admin.billing.paidLabel')}</th>
                  <th className="pb-2 font-medium">{t('admin.billing.status')}</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td className="py-3 text-[#4A5A52]" colSpan={6}>{t('admin.billing.empty')}</td>
                  </tr>
                ) : (
                  visible.map((invoice) => {
                    const status = invoiceStatus(invoice, today, t);
                    return (
                      <tr key={invoice.id} className="border-t border-[#E2E9E5]">
                        <td className="py-3 font-medium text-[#0E2218]">
                          <button type="button" className="hover:text-[#00803A]" onClick={() => void openPdf(invoice.id)}>{mark(invoice.id)}</button>
                        </td>
                        <td className="py-3">{invoice.customerId ? <Link className="hover:text-[#00803A]" href={`/customers/${invoice.customerId}`}>{invoice.name}</Link> : invoice.name}</td>
                        <td className="py-3 text-[#4A5A52]">{deliveredLabel(invoice.delivered ?? [])}</td>
                        <td className="py-3">{money(invoice.total)}</td>
                        <td className="py-3">{money(invoice.paid ?? 0)}</td>
                        <td className="py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${status.tone}`}>{status.label}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {board && board.collections.length > 0 ? (
        <section className={panel}>
          <h2 className="mb-2 text-base font-semibold text-[#0E2218]">{t('admin.billing.collection')}</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#4A5A52]">
                <th className="pb-2 font-medium">{t('admin.billing.rider')}</th>
                <th className="pb-2 font-medium">{t('admin.billing.date')}</th>
                <th className="pb-2 font-medium">{t('admin.billing.total')}</th>
              </tr>
            </thead>
            <tbody>
              {board.collections.map((collection) => (
                <tr key={collection.id} className="border-t border-[#E2E9E5]">
                  <td className="py-3">{collection.rider}</td>
                  <td className="py-3">{collection.date}</td>
                  <td className="py-3">{money(collection.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
      {board?.statements && board.statements.length > 0 ? (
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.billing.statements')}</h2>
          {board.statements.map((row) => (
            <p key={row.id} className="mt-2 text-sm text-[#4A5A52]">
              {row.name} · {row.periodStart} – {row.periodEnd} · {money(row.total)}
            </p>
          ))}
        </section>
      ) : null}
      {canWrite && board && board.customers.length > 0 ? (
        <button type="button" className="self-start text-sm font-medium text-[#00803A]" onClick={() => toggle('mode')}>
          {t('admin.billing.mode')}
        </button>
      ) : null}
    </div>
  );
}

function Metric({ label, value, detail, tone }: { label: string; value: string; detail?: string; tone?: 'green' | 'warm' }) {
  const color = tone === 'green' ? 'text-[#00803A]' : tone === 'warm' ? 'text-[#C56A1A]' : 'text-[#0E2218]';
  return (
    <article className="rounded-2xl border border-[#E2E9E5] bg-white px-4 py-3">
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${color}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-[#4A5A52]">{detail}</p> : null}
    </article>
  );
}

function customerLabel(customer: { name: string; phone?: string }): string {
  return customer.phone ? `${customer.name} · ${customer.phone}` : customer.name;
}

function owed(invoice: Invoice): number {
  return Math.max(0, invoice.total - (invoice.paid ?? 0));
}

function matches(invoice: Invoice, filter: FilterName, today: string): boolean {
  const due = owed(invoice);
  const late = daysAfter(invoice.periodEnd, today) >= 7 && due > 0;
  if (filter === 'unpaid') {
    return due > 0;
  }
  if (filter === 'overdue') {
    return late;
  }
  if (filter === 'paid') {
    return due === 0 && invoice.total > 0;
  }
  return true;
}

function invoiceStatus(invoice: Invoice, today: string, t: (key: MessageKey) => string): { label: string; tone: string } {
  const due = owed(invoice);
  const age = daysAfter(invoice.periodEnd, today);
  if (invoice.pending) {
    return { label: t('admin.billing.proofPending'), tone: 'bg-[#FEF3C7] text-[#B45309]' };
  }
  if (due === 0 && invoice.total > 0) {
    const methods = invoice.methods ?? [];
    if (methods.includes('BANK_TRANSFER') && !methods.includes('CASH')) {
      return { label: t('admin.billing.paidTransfer'), tone: 'bg-[#E7F6EC] text-[#17803D]' };
    }
    if (methods.includes('CASH')) {
      return { label: t('admin.billing.paidCash'), tone: 'bg-[#E7F6EC] text-[#17803D]' };
    }
    return { label: t('admin.billing.paidLabel'), tone: 'bg-[#E7F6EC] text-[#17803D]' };
  }
  if ((invoice.paid ?? 0) > 0 && due > 0) {
    return { label: t('admin.billing.partPaid'), tone: 'bg-[#EEF2FF] text-[#4F46E5]' };
  }
  if (age >= 7 && due > 0) {
    return { label: `${t('admin.billing.overdue')} ${age} ${t('admin.billing.days')}`, tone: 'bg-[#FEE2E2] text-[#DC2626]' };
  }
  return { label: t('admin.billing.unpaid'), tone: 'bg-[#F4F7F5] text-[#4A5A52]' };
}

function filterKey(filter: FilterName): MessageKey {
  if (filter === 'unpaid') {
    return 'admin.billing.unpaid';
  }
  if (filter === 'overdue') {
    return 'admin.billing.overdue';
  }
  if (filter === 'paid') {
    return 'admin.billing.paidLabel';
  }
  return 'admin.billing.all';
}

function methodKey(method: string): MessageKey {
  if (method === 'CASH') {
    return 'admin.billing.cash';
  }
  if (method === 'BANK_TRANSFER') {
    return 'admin.billing.bank';
  }
  return 'admin.billing.other';
}

function deliveredLabel(rows: { unit: string; qty: number }[]): string {
  if (rows.length === 0) {
    return '—';
  }
  return rows.map((row) => `${row.qty} × ${prettyUnit(row.unit)}`).join(' · ');
}

function prettyUnit(unit: string): string {
  const compact = unit.replace(/\s/g, '').toLowerCase();
  if (compact === '1l') {
    return '1 L';
  }
  if (compact === '0.5l' || compact === '500ml') {
    return '½ L';
  }
  return unit;
}

function mark(id: string): string {
  return id.slice(-6).toUpperCase();
}

function share(part: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((part / total) * 100);
}

function periodOf(rows: Invoice[], locale: 'en' | 'ur'): string {
  if (rows.length === 0) {
    return '';
  }
  const start = [...rows].sort((left, right) => left.periodStart.localeCompare(right.periodStart))[0]?.periodStart ?? '';
  const end = [...rows].sort((left, right) => right.periodEnd.localeCompare(left.periodEnd))[0]?.periodEnd ?? '';
  if (!start || !end) {
    return '';
  }
  return `${dayLabel(start, locale, false)} – ${dayLabel(end, locale, false)}`;
}

function daysAfter(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 0;
  }
  return Math.round((end - start) / 86_400_000);
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function previousWeek(billingDate: string): { start: string; end: string } {
  const weekday = new Date(`${billingDate}T00:00:00.000Z`).getUTCDay();
  const daysSinceSunday = weekday === 0 ? 7 : weekday;
  const end = addDays(billingDate, -daysSinceSunday);
  return { start: addDays(end, -6), end };
}

function nextRun(weekday: number, hour: number, today: string, nowHour: number): string {
  const date = new Date(`${today}T00:00:00.000Z`);
  let delta = (weekday - date.getUTCDay() + 7) % 7;
  if (delta === 0 && nowHour >= hour) {
    delta = 7;
  }
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function karachiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function karachiHour(now: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(now));
}

function dayLabel(iso: string, locale: 'en' | 'ur', withWeekday: boolean): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: withWeekday ? 'long' : undefined,
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}

function runClock(hour: number, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2026, 0, 1, hour, 0, 0)));
}

function clock(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
    timeZone: 'Asia/Karachi',
  }).format(new Date(iso));
}
