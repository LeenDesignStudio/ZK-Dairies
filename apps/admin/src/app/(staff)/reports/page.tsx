'use client';

import type { MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Column = { key: string; kind: 'text' | 'money' | 'number' };
type Table = { columns: Column[]; rows: Record<string, string | number | null>[] };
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

const inputClass = 'mt-1 h-9 w-full rounded-md border bg-background px-3';

function label(map: Record<string, MessageKey>, value: string): MessageKey | null {
  return Object.prototype.hasOwnProperty.call(map, value) ? (map[value] ?? null) : null;
}

export default function ReportsPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [report, setReport] = useState<ReportName>('deliveries');
  const [from, setFrom] = useState('2026-12-06');
  const [to, setTo] = useState('2026-12-14');
  const [table, setTable] = useState<Table | null>(null);
  const [error, setError] = useState('');
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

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
    })();
  }, [call, from, locale, report, to]);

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

  return (
    <Stack>
      <PageHeader title={t('admin.reports.title')}>
        <Button type="button" onClick={() => void download('csv')}>{t('admin.reports.csv')}</Button>
        <Button type="button" variant="outline" onClick={() => void download('xlsx')}>{t('admin.reports.xlsx')}</Button>
        <Button type="button" variant="outline" onClick={() => void download('pdf')}>{t('admin.reports.pdf')}</Button>
      </PageHeader>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          {t('admin.reports.title')}
          <select className={inputClass} value={report} onChange={(event) => setReport(event.target.value as ReportName)}>
            {REPORTS.map((name) => (
              <option key={name} value={name}>{t(REPORT_KEYS[name])}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          {t('admin.reports.from')}
          <input className={inputClass} type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
        </label>
        <label className="text-sm">
          {t('admin.reports.to')}
          <input className={inputClass} type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
        </label>
      </div>
      {table && table.rows.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.reports.empty')}</p> : null}
      {table && table.rows.length > 0 ? (
        <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              {table.columns.map((column) => {
                const key = label(COLUMN_KEYS, column.key);
                return <th key={column.key} className="px-2 py-2 font-medium">{key ? t(key) : column.key}</th>;
              })}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, index) => (
              <tr key={index} className="border-b">
                {table.columns.map((column) => (
                  <td key={column.key} className="px-2 py-2">{text(column, row[column.key] ?? null)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      ) : null}
    </Stack>
  );
}
