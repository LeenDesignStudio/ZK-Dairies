'use client';

import { formatPaisa } from '@zk/shared';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type SubscriptionRow = {
  id: string;
  name: string;
  phone: string;
  zone: string;
  product: string;
  qtyPerDay: number;
  slot: string;
  startDate: string;
  status: 'ACTIVE' | 'PAUSED';
  nextDate: string | null;
  nextStatus: string | null;
  balancePaisa?: number;
};

type ChangeRow = {
  id: string;
  name: string;
  phone: string;
  qtyPerDay: number;
  slot: string;
  status: string;
  source: string;
  at: string;
};

type TicketRow = {
  id: string;
  name: string;
  phone: string;
  subject: string;
  status: string;
};

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  area: string;
  address: string;
  status: string;
};

type ImportReport = {
  dryRun: boolean;
  created: number;
  ready: { row: number; name: string; phone: string; zone: string; product: string }[];
  errors: { row: number; message: string }[];
};

export default function CustomersPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canImport = session?.user.permissions.includes('users.write') ?? false;
  const fileRef = useRef<HTMLInputElement>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [changes, setChanges] = useState<ChangeRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [slot, setSlot] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [pending, setPending] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [page, setPage] = useState(0);

  const load = useCallback(async (): Promise<void> => {
    const response = await call('/customers');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof body !== 'object' || body === null) {
      setError(messageFrom(locale, body));
      return;
    }
    const record = body as { subscriptions?: SubscriptionRow[]; leads?: LeadRow[]; changes?: ChangeRow[]; tickets?: TicketRow[] };
    setSubscriptions(record.subscriptions ?? []);
    setLeads(record.leads ?? []);
    setChanges(record.changes ?? []);
    setTickets(record.tickets ?? []);
  }, [call, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(0);
  }, [query, zone, status, slot, dueOnly]);

  async function onImport(dryRun: boolean): Promise<void> {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError(t('admin.customers.importMissing'));
      return;
    }
    setPending(true);
    setError('');
    const response = await call('/customers/import', {
      method: 'POST',
      body: JSON.stringify({ csv: await file.text(), dryRun }),
    });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    if (!response.ok || typeof body !== 'object' || body === null) {
      setError(messageFrom(locale, body));
      return;
    }
    setReport(body as ImportReport);
    if (!dryRun) {
      await load();
    }
  }

  const zones = useMemo(() => [...new Set(subscriptions.map((row) => row.zone))].sort(), [subscriptions]);
  const needle = query.trim().toLowerCase();
  const visible = subscriptions.filter((row) => {
    const matchesQuery = needle.length === 0 || `${row.name} ${row.phone} ${row.zone}`.toLowerCase().includes(needle);
    const matchesZone = zone === '' || row.zone === zone;
    const matchesStatus = status === '' || row.status === status;
    const matchesSlot = slot === '' || row.slot === slot;
    const matchesDue = !dueOnly || (row.balancePaisa ?? 0) > 0;
    return matchesQuery && matchesZone && matchesStatus && matchesSlot && matchesDue;
  });
  const leadVisible = leads.filter((row) => {
    if (status !== '' || slot !== '' || dueOnly || zone !== '') return false;
    return needle.length === 0 || `${row.name} ${row.phone} ${row.area} ${row.address}`.toLowerCase().includes(needle);
  });
  const pageSize = 8;
  const total = visible.length + leadVisible.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * pageSize;
  const pageRows = [...visible.map((row) => ({ kind: 'subscription' as const, row })), ...leadVisible.map((row) => ({ kind: 'lead' as const, row }))].slice(start, start + pageSize);
  const activeCount = subscriptions.filter((row) => row.status === 'ACTIVE').length;
  const pausedCount = subscriptions.filter((row) => row.status === 'PAUSED').length;

  function downloadBooks(): void {
    void (async () => {
      const response = await call('/handover/export');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null || !('money' in body)) {
        setError(messageFrom(locale, body));
        return;
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zk-books.json';
      link.click();
      URL.revokeObjectURL(url);
    })();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.customers.title')}</h1>
          <p className={`mt-1 ${screenLead}`}>
            {activeCount} {t('admin.status.active').toLowerCase()} · {pausedCount} {t('admin.status.paused').toLowerCase()} · {leads.length} {t('admin.customers.leadsShort')}
          </p>
        </div>
        {canImport ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen((open) => !open)}>{t('admin.customers.importCsv')}</Button>
            <Button type="button" variant="outline" onClick={downloadBooks}>{t('admin.customers.handover')}</Button>
          </div>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {canImport && importOpen ? (
        <form
          className={`grid gap-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void onImport(true);
          }}
        >
          <h2 className="font-medium">{t('admin.customers.importTitle')}</h2>
          <p className="text-sm text-[#4A5A52]">{t('admin.customers.importHint')}</p>
          <label className="text-sm">
            {t('admin.customers.importFile')}
            <input ref={fileRef} className="mt-1 block text-sm" type="file" accept=".csv,text/csv" />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{t('admin.customers.importCheck')}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => void onImport(false)}>{t('admin.customers.importApply')}</Button>
          </div>
          <p className="text-sm text-[#4A5A52]">{t('admin.customers.handoverHint')}</p>
          {report ? (
            <div className="text-sm">
              <p>
                {t('admin.customers.importReady')} {report.ready.length}. {t('admin.customers.importErrors')} {report.errors.length}. {t('admin.customers.importCreated')} {report.created}.
              </p>
              {report.errors.length > 0 ? (
                <table className="mt-2 w-full text-start">
                  <thead>
                    <tr className="border-b">
                      <th className="py-2 pe-3">{t('admin.customers.importRow')}</th>
                      <th className="py-2">{t('admin.customers.importMessage')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.errors.map((issue) => (
                      <tr key={`${issue.row}-${issue.message}`} className="border-b">
                        <td className="py-2 pe-3">{issue.row}</td>
                        <td className="py-2">{issue.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          ) : null}
        </form>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[#4A5A52]" aria-hidden="true" />
          <input
            className="h-10 w-full rounded-xl border border-[#E2E9E5] bg-white ps-9 pe-3 text-sm"
            placeholder={t('admin.customers.searchPlace')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <FilterSelect label={t('admin.customers.status')} value={status} onChange={setStatus}>
          <option value="">{t('admin.customers.allStatuses')}</option>
          <option value="ACTIVE">{t('admin.status.active')}</option>
          <option value="PAUSED">{t('admin.status.paused')}</option>
        </FilterSelect>
        <FilterSelect label={t('admin.customers.zone')} value={zone} onChange={setZone}>
          <option value="">{t('admin.customers.allZones')}</option>
          {zones.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </FilterSelect>
        <FilterSelect label={t('admin.customers.slot')} value={slot} onChange={setSlot}>
          <option value="">{t('admin.customers.allSlots')}</option>
          <option value="MORNING">{t('admin.deliveries.morning')}</option>
          <option value="EVENING">{t('admin.deliveries.evening')}</option>
        </FilterSelect>
        <button
          type="button"
          className={`h-9 rounded-full px-3 text-sm ${dueOnly ? 'bg-[#0E2218] text-white' : 'text-[#0E2218]'}`}
          onClick={() => setDueOnly((value) => !value)}
        >
          {t('admin.customers.balanceDue')}
        </button>
        <p className="ms-auto text-sm text-[#4A5A52]">{total.toLocaleString(locale === 'ur' ? 'ur' : 'en')} {t('admin.customers.results')}</p>
      </div>
      <div className={panel}>
        <h2 className="mb-2 text-base font-semibold text-[#0E2218]">{t('admin.customers.allCustomers')}</h2>
        {total === 0 ? <p className="py-6 text-sm text-[#4A5A52]">{t('admin.customers.empty')}</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52] whitespace-nowrap">
                <th className="py-2 pe-3 font-medium">{t('admin.customers.profile')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.customers.phone')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.customers.zone')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.customers.plan')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.customers.balance')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.customers.since')}</th>
                <th className="py-2 font-medium">{t('admin.customers.status')}</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((item) => item.kind === 'subscription' ? (
                <tr key={`sub-${item.row.id}`} className="border-b border-[#E2E9E5] whitespace-nowrap">
                  <td className="py-3 pe-3 font-medium text-[#0E2218]">
                    <Link className="hover:underline" href={`/customers/${item.row.id}`}>{item.row.name}</Link>
                  </td>
                  <td className="py-3 pe-3 text-[#4A5A52]">{item.row.phone}</td>
                  <td className="py-3 pe-3">{item.row.zone}</td>
                  <td className="py-3 pe-3">{planText(item.row, t)}</td>
                  <td className="py-3 pe-3">{formatPaisa(item.row.balancePaisa ?? 0, locale === 'ur' ? 'ur' : 'en')}</td>
                  <td className="py-3 pe-3">{sinceLabel(item.row.startDate, locale === 'ur' ? 'ur' : 'en')}</td>
                  <td className="py-3">
                    <StatusPill {...subscriptionPill(item.row, t)} />
                  </td>
                </tr>
              ) : (
                <tr key={`lead-${item.row.id}`} className="border-b border-[#E2E9E5] whitespace-nowrap">
                  <td className="py-3 pe-3 font-medium text-[#0E2218]">{item.row.name}</td>
                  <td className="py-3 pe-3 text-[#4A5A52]">{item.row.phone}</td>
                  <td className="py-3 pe-3">{item.row.area}</td>
                  <td className="py-3 pe-3">—</td>
                  <td className="py-3 pe-3">—</td>
                  <td className="py-3 pe-3">—</td>
                  <td className="py-3">
                    <StatusPill label={t('admin.customers.leadStatus')} tone="amber" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#4A5A52]">
          <p>
            {total === 0 ? t('admin.customers.empty') : `${t('admin.customers.showing')} ${start + 1}–${Math.min(start + pageSize, total)} ${t('admin.customers.of')} ${total.toLocaleString(locale === 'ur' ? 'ur' : 'en')}`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>{t('admin.customers.previous')}</Button>
            <Button type="button" variant="outline" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>{t('admin.customers.nextPage')}</Button>
          </div>
        </div>
      </div>
      <h2 className="text-xl font-semibold">{t('admin.customers.history')}</h2>
      {changes.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.historyEmpty')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.qty')}</th>
              <th className="py-2 pe-3">{t('admin.customers.slot')}</th>
              <th className="py-2 pe-3">{t('admin.customers.status')}</th>
              <th className="py-2">{t('admin.customers.when')}</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.qtyPerDay}</td>
                <td className="py-2 pe-3">{row.slot}</td>
                <td className="py-2 pe-3">
                  <StatusPill label={row.status === 'PAUSED' ? t('admin.status.paused') : t('admin.status.active')} tone={row.status === 'PAUSED' ? 'amber' : 'green'} />
                </td>
                <td className="py-2">{row.at.slice(0, 16).replace('T', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-xl font-semibold">{t('admin.customers.requests')}</h2>
      {tickets.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.none')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2">{t('admin.customers.requests')}</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2">{row.subject}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-1 text-sm text-[#4A5A52]">
      {label}
      <select className="h-9 bg-transparent font-medium text-[#0E2218] outline-none" value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' | 'paused' | 'violet' }) {
  const color = {
    green: 'bg-[#EAF8EF] text-[#00803A]',
    amber: 'bg-[#FFF6E8] text-[#C56A1A]',
    paused: 'bg-[#F4F7F5] text-[#4A5A52]',
    violet: 'bg-[#F3EEFF] text-[#6D28D9]',
  }[tone];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>{label}</span>;
}

function planText(row: SubscriptionRow, translate: (key: 'admin.deliveries.evening' | 'admin.deliveries.morning') => string): string {
  const size = row.product.split(' ').at(-1) ?? row.product;
  const slot = row.slot === 'EVENING' ? translate('admin.deliveries.evening') : translate('admin.deliveries.morning');
  return `${row.qtyPerDay} × ${size} · ${slot.toLowerCase()}`;
}

function subscriptionPill(row: SubscriptionRow, translate: (key: 'admin.status.paused' | 'admin.customers.newStatus' | 'admin.status.active') => string): { label: string; tone: 'green' | 'paused' | 'violet' } {
  if (row.status === 'PAUSED') return { label: translate('admin.status.paused'), tone: 'paused' };
  if (startedRecently(row.startDate)) return { label: translate('admin.customers.newStatus'), tone: 'violet' };
  return { label: translate('admin.status.active'), tone: 'green' };
}

function sinceLabel(iso: string, locale: 'en' | 'ur'): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}

function startedRecently(iso: string): boolean {
  const start = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(today)) return false;
  const days = (today - start) / 86_400_000;
  return days >= 0 && days <= 7;
}
