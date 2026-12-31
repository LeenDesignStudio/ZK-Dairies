'use client';

import type { MessageKey } from '@zk/i18n';
import { formatRupees } from '@zk/shared';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';
import { usePaged } from '@/components/kit';

type Column = { key: string; kind: 'text' | 'money' | 'number' };
type Table = { columns: Column[]; rows: Record<string, string | number | null>[]; days?: { date: string; amount: number }[] };
type RangeName = 'week' | 'month' | 'custom';
const REPORTS = ['deliveries', 'subscribers', 'revenue', 'aging', 'reconciliation', 'stock', 'tickets', 'wallets', 'topups', 'credits', 'cohorts', 'demand', 'performance', 'products', 'collections'] as const;
type ReportName = (typeof REPORTS)[number];

const REPORT_KEYS: Record<ReportName, MessageKey> = {
  deliveries: 'admin.reports.deliveries',
  subscribers: 'admin.reports.subscribers',
  revenue: 'admin.reports.revenue',
  aging: 'admin.reports.aging',
  reconciliation: 'admin.reports.reconciliation',
  stock: 'admin.reports.stock',
  tickets: 'admin.reports.tickets',
  wallets: 'admin.reports.wallets',
  topups: 'admin.reports.topups',
  credits: 'admin.reports.credits',
  cohorts: 'admin.reports.cohorts',
  demand: 'admin.reports.demand',
  performance: 'admin.reports.performance',
  products: 'admin.reports.products',
  collections: 'admin.reports.collections',
};

const COLUMN_KEYS: Record<string, MessageKey> = {
  zone: 'admin.reports.col.zone',
  slot: 'admin.reports.col.slot',
  rider: 'admin.reports.col.rider',
  delivered: 'admin.reports.col.delivered',
  failed: 'admin.reports.col.failed',
  missed: 'admin.reports.col.missed',
  metric: 'admin.reports.col.metric',
  count: 'admin.reports.col.count',
  amount: 'admin.reports.col.amount',
  bucket: 'admin.reports.col.bucket',
  date: 'admin.reports.col.date',
  expected: 'admin.reports.col.expected',
  collected: 'admin.reports.col.collected',
  handed: 'admin.reports.col.handed',
  variance: 'admin.reports.col.variance',
  closed: 'admin.reports.col.closed',
  product: 'admin.reports.col.product',
  received: 'admin.reports.col.received',
  loaded: 'admin.reports.col.loaded',
  returned: 'admin.reports.col.returned',
  waste: 'admin.reports.col.waste',
  category: 'admin.reports.col.category',
  opened: 'admin.reports.col.opened',
  resolved: 'admin.reports.col.resolved',
  hours: 'admin.reports.col.hours',
  kind: 'admin.reports.col.kind',
  method: 'admin.reports.col.method',
  type: 'admin.reports.col.type',
  cohort: 'admin.reports.col.cohort',
  started: 'admin.reports.col.started',
  active: 'admin.reports.col.active',
  cancelled: 'admin.reports.col.cancelled',
  retained: 'admin.reports.col.retained',
  demand: 'admin.reports.col.demand',
  onTime: 'admin.reports.col.onTime',
  rating: 'admin.reports.col.rating',
  minutes: 'admin.reports.col.minutes',
  addon: 'admin.reports.col.addon',
  qty: 'admin.reports.col.qty',
};

const METRIC_KEYS: Record<string, MessageKey> = {
  active: 'admin.reports.metric.active',
  paused: 'admin.reports.metric.paused',
  new: 'admin.reports.metric.new',
  cancelled: 'admin.reports.metric.cancelled',
  invoiced: 'admin.reports.metric.invoiced',
  collected: 'admin.reports.metric.collected',
};

const CLOSED_KEYS: Record<string, MessageKey> = {
  yes: 'admin.reports.yes',
  no: 'admin.reports.no',
};

const VALUE_KEYS: Record<string, MessageKey> = {
  positive: 'admin.reports.value.positive',
  negative: 'admin.reports.value.negative',
  zero: 'admin.reports.value.zero',
  CREDIT: 'admin.reports.value.credit',
  REFUND: 'admin.reports.value.refund',
  PROMO: 'admin.reports.value.promo',
  REFERRAL: 'admin.reports.value.referral',
  CASHBACK: 'admin.reports.value.cashback',
  LOYALTY: 'admin.reports.value.loyalty',
  DEPOSIT: 'admin.reports.value.deposit',
  ADJUSTMENT: 'admin.reports.value.adjustment',
  CASH: 'admin.reports.value.cash',
  BANK_TRANSFER: 'admin.reports.value.bank',
  OTHER: 'admin.reports.value.other',
  jazzcash: 'admin.reports.value.jazzcash',
  easypaisa: 'admin.reports.value.easypaisa',
  card: 'admin.reports.value.card',
  bank: 'admin.reports.value.bank',
};

const TAB_KEYS: Partial<Record<ReportName, MessageKey>> = {
  revenue: 'admin.reports.revenueTab',
  reconciliation: 'admin.reports.cashTab',
  stock: 'admin.reports.stockTab',
};

const AGE_COLOR: Record<string, string> = {
  '0-7': 'text-[#0E2218]',
  '8-14': 'text-[#C56A1A]',
  '15-30': 'text-[#C24141]',
  '30+': 'text-[#B42318]',
};

const inputClass = 'h-10 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

function label(map: Record<string, MessageKey>, value: string): MessageKey | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? (map[value] ?? null) : null;
}

export default function ReportsPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const today = karachiToday();
  const [report, setReport] = useState<ReportName>('revenue');
  const [range, setRange] = useState<RangeName>('week');
  const [from, setFrom] = useState(weekOf(today).from);
  const [to, setTo] = useState(weekOf(today).to);
  const [table, setTable] = useState<Table | null>(null);
  const [aging, setAging] = useState<Table | null>(null);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const money = (paisa: number) => formatRupees(paisa, locale === 'ur' ? 'ur' : 'en');

  useEffect(() => {
    void (async () => {
      const response = await call(`/reports/${report}?from=${from}&to=${to}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null || !('columns' in body)) {
        setTable(null);
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setTable(body as Table);
      if (report !== 'revenue') {
        setAging(null);
        return;
      }
      const aged = await call(`/reports/aging?from=${from}&to=${to}`);
      const agedBody: unknown = await aged.json().catch(() => null);
      setAging(aged.ok && isTable(agedBody) ? agedBody : null);
    })();
  }, [call, from, locale, report, to]);

  function chooseRange(next: RangeName): void {
    setRange(next);
    if (next === 'week') {
      const span = weekOf(today);
      setFrom(span.from);
      setTo(span.to);
    }
    if (next === 'month') {
      const span = monthOf(today);
      setFrom(span.from);
      setTo(span.to);
    }
  }

  function text(column: Column, value: string | number | null): string {
    if (value === null) {
      return '—';
    }
    if (column.kind === 'money' && typeof value === 'number') {
      return money(value);
    }
    if (column.key === 'metric' && typeof value === 'string') {
      const key = label(METRIC_KEYS, value);
      return key ? t(key) : value;
    }
    if ((column.key === 'closed' || column.key === 'addon') && typeof value === 'string') {
      const key = label(CLOSED_KEYS, value);
      return key ? t(key) : value;
    }
    if ((column.key === 'kind' || column.key === 'type' || column.key === 'method') && typeof value === 'string') {
      const key = label(VALUE_KEYS, value);
      return key ? t(key) : value;
    }
    return String(value);
  }

  async function download(format: 'csv' | 'xlsx' | 'pdf'): Promise<void> {
    setError('');
    const response = await call(`/reports/${report}/export?from=${from}&to=${to}&format=${format}`);
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const invoiced = amountNamed(table, 'invoiced');
  const collected = amountNamed(table, 'collected');
  const days = table?.days ?? [];
  const widest = Math.max(1, ...days.map((day) => day.amount));

  const page = usePaged(table?.rows ?? []);
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.reports.title')}</h1>
          <p className={screenLead}>{t('admin.reports.lead')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#F4F7F5] p-1">
            {(['week', 'month', 'custom'] as const).map((name) => (
              <button
                key={name}
                type="button"
                className={`rounded-lg px-3 py-1.5 text-sm ${range === name ? 'bg-white font-medium text-[#0E2218] shadow-sm' : 'text-[#4A5A52]'}`}
                onClick={() => chooseRange(name)}
              >
                {t(name === 'week' ? 'admin.reports.thisWeek' : name === 'month' ? 'admin.reports.thisMonth' : 'admin.reports.custom')}
              </button>
            ))}
          </div>
          <div className="relative">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setExportOpen((open) => !open)}>
              <Download className="size-4" aria-hidden="true" />
              {t('admin.reports.export')}
            </Button>
            {exportOpen ? (
              <div className="absolute end-0 z-10 mt-2 w-44 rounded-xl border border-[#E2E9E5] bg-white p-1 shadow-lg">
                {(['xlsx', 'pdf', 'csv'] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-[#F6F8F7]"
                    onClick={() => {
                      setExportOpen(false);
                      void download(format);
                    }}
                  >
                    {t(format === 'xlsx' ? 'admin.reports.xlsx' : format === 'pdf' ? 'admin.reports.pdf' : 'admin.reports.csv')}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {range === 'custom' ? (
        <div className="flex flex-wrap gap-3">
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reports.from')}
            <input className={`mt-1 block ${inputClass}`} type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
          </label>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reports.to')}
            <input className={`mt-1 block ${inputClass}`} type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {REPORTS.map((name) => (
          <button
            key={name}
            type="button"
            className={`rounded-full px-3 py-1.5 text-sm ${report === name ? 'bg-[#0E2218] font-medium text-white' : 'text-[#4A5A52]'}`}
            onClick={() => setReport(name)}
          >
            {t(TAB_KEYS[name] ?? REPORT_KEYS[name])}
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {report === 'revenue' && table ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label={t('admin.reports.metric.invoiced')} value={money(invoiced)} />
            <Metric label={t('admin.reports.metric.collected')} value={money(collected)} tone="green" />
            <Metric label={t('admin.reports.rate')} value={rateLabel(invoiced, collected, t('admin.reports.dash'))} />
            <Metric label={t('admin.reports.daysToPay')} value={t('admin.reports.dash')} />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(16rem,20rem)]">
            <section className={panel}>
              <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.reports.byDay')}</h2>
              <ul className="mt-4 flex flex-col gap-3">
                {days.map((day) => (
                  <li key={day.date} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                    <span className="text-[#4A5A52]">{dayTick(day.date, locale)}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-[#F4F7F5]">
                      <span className="block h-full rounded-full bg-[#00803A]" style={{ width: `${Math.round((day.amount / widest) * 100)}%` }} />
                    </span>
                    <span className="tabular-nums text-[#0E2218]">{money(day.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className={panel}>
              <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.reports.byAge')}</h2>
              <ul className="mt-4 flex flex-col gap-3 text-sm">
                {(aging?.rows ?? []).map((row) => {
                  const bucket = String(row.bucket ?? '');
                  const amount = typeof row.amount === 'number' ? row.amount : 0;
                  return (
                    <li key={bucket} className="flex items-center justify-between gap-3">
                      <span className="text-[#4A5A52]">{t('desk.rep.ageDays').replace('{range}', bucket.replace('-', '–'))}</span>
                      <span className={`font-medium ${AGE_COLOR[bucket] ?? 'text-[#0E2218]'}`}>{money(amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </>
      ) : null}
      {report !== 'revenue' && table && table.rows.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.reports.empty')}</p> : null}
      {report !== 'revenue' && table && table.rows.length > 0 ? (
        <div className={`overflow-x-auto ${panel}`}>
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-[#4A5A52]">
                {table.columns.map((column) => {
                  const key = label(COLUMN_KEYS, column.key);
                  return <th key={column.key} className="px-2 py-2 font-medium">{key ? t(key) : column.key}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {page.shown.map((row, index) => (
                <tr key={index} className="border-b border-[#E2E9E5] last:border-0">
                  {table.columns.map((column) => (
                    <td key={column.key} className="px-2 py-2">{text(column, row[column.key] ?? null)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {page.pager}
        </div>
      ) : null}
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'green' }) {
  return (
    <article className="rounded-2xl border border-[#E2E9E5] bg-white px-4 py-3">
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${tone === 'green' ? 'text-[#00803A]' : 'text-[#0E2218]'}`}>{value}</p>
    </article>
  );
}

function amountNamed(table: Table | null, metric: string): number {
  const row = table?.rows.find((item) => item.metric === metric);
  return typeof row?.amount === 'number' ? row.amount : 0;
}

function rateLabel(invoiced: number, collected: number, empty: string): string {
  if (invoiced <= 0) {
    return empty;
  }
  const pct = Math.round((collected / invoiced) * 1000) / 10;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function isTable(value: unknown): value is Table {
  return typeof value === 'object' && value !== null && 'columns' in value && 'rows' in value;
}

function karachiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekOf(iso: string): { from: string; to: string } {
  const weekday = new Date(`${iso}T00:00:00.000Z`).getUTCDay();
  const monday = shiftDate(iso, weekday === 0 ? -6 : 1 - weekday);
  return { from: monday, to: shiftDate(monday, 6) };
}

function monthOf(iso: string): { from: string; to: string } {
  const [year, month] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(year ?? 2026, month ?? 1, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, '0')}` };
}

function dayTick(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}
