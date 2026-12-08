'use client';

import type { MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader, panel } from '@/components/screen';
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
    const matchesQuery = needle.length === 0 || row.name.toLowerCase().includes(needle) || row.phone.toLowerCase().includes(needle);
    const matchesZone = zone === '' || row.zone === zone;
    const matchesStatus = status === '' || row.status === status;
    const matchesSlot = slot === '' || row.slot === slot;
    const matchesDue = !dueOnly || (row.balancePaisa ?? 0) > 0;
    return matchesQuery && matchesZone && matchesStatus && matchesSlot && matchesDue;
  });

  return (
    <Stack>
      <PageHeader title={t('admin.customers.title')}>
        <Button
          variant="outline"
          onClick={() => {
            void (async () => {
              const response = await call('/customers/export');
              const body: unknown = await response.json().catch(() => null);
              if (!response.ok || typeof body !== 'object' || body === null || !('csv' in body) || typeof body.csv !== 'string') {
                setError(messageFrom(locale, body));
                return;
              }
              const url = URL.createObjectURL(new Blob([body.csv], { type: 'text/csv' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = 'customers.csv';
              link.click();
              URL.revokeObjectURL(url);
            })();
          }}
        >
          {t('admin.ops.export')}
        </Button>
      </PageHeader>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {canImport ? (
        <form
          className={`grid gap-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void onImport(true);
          }}
        >
          <h2 className="font-medium">{t('admin.customers.importTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('admin.customers.importHint')}</p>
          <label className="text-sm">
            {t('admin.customers.importFile')}
            <input ref={fileRef} className="mt-1 block text-sm" type="file" accept=".csv,text/csv" />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>{t('admin.customers.importCheck')}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => void onImport(false)}>{t('admin.customers.importApply')}</Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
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
              }}
            >
              {t('admin.customers.handover')}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{t('admin.customers.handoverHint')}</p>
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
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          {t('admin.customers.search')}
          <input className="mt-1 h-9 w-56 rounded-md border bg-background px-3" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className="text-sm">
          {t('admin.customers.zone')}
          <select className="mt-1 h-9 rounded-md border bg-background px-2" value={zone} onChange={(event) => setZone(event.target.value)}>
            <option value="">{t('admin.customers.allZones')}</option>
            {zones.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          {t('admin.customers.status')}
          <select className="mt-1 h-9 rounded-md border bg-background px-2" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t('admin.customers.allStatuses')}</option>
            <option value="ACTIVE">{t('admin.status.active')}</option>
            <option value="PAUSED">{t('admin.status.paused')}</option>
          </select>
        </label>
        <label className="text-sm">
          {t('admin.customers.slot')}
          <select className="mt-1 h-9 rounded-md border bg-background px-2" value={slot} onChange={(event) => setSlot(event.target.value)}>
            <option value="">{t('admin.customers.allSlots')}</option>
            <option value="MORNING">{t('admin.deliveries.morning')}</option>
            <option value="EVENING">{t('admin.deliveries.evening')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={dueOnly} onChange={(event) => setDueOnly(event.target.checked)} />
          {t('admin.customers.balanceDue')}
        </label>
      </div>
      {visible.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.empty')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.zone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.product')}</th>
              <th className="py-2 pe-3">{t('admin.customers.qty')}</th>
              <th className="py-2 pe-3">{t('admin.customers.slot')}</th>
              <th className="py-2 pe-3">{t('admin.customers.start')}</th>
              <th className="py-2 pe-3">{t('admin.customers.status')}</th>
              <th className="py-2 pe-3">{t('admin.customers.balance')}</th>
              <th className="py-2">{t('admin.customers.next')}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">
                  <Link className="text-primary underline-offset-4 hover:underline" href={`/customers/${row.id}`}>{row.name}</Link>
                </td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2 pe-3">{row.zone}</td>
                <td className="py-2 pe-3">{row.product}</td>
                <td className="py-2 pe-3">{row.qtyPerDay}</td>
                <td className="py-2 pe-3">{row.slot}</td>
                <td className="py-2 pe-3">{row.startDate}</td>
                <td className="py-2 pe-3">
                  <StatusPill label={row.status === 'PAUSED' ? t('admin.status.paused') : t('admin.status.active')} tone={row.status === 'PAUSED' ? 'amber' : 'green'} />
                </td>
                <td className="py-2 pe-3">{formatPaisa(row.balancePaisa ?? 0, locale === 'ur' ? 'ur' : 'en')}</td>
                <td className="py-2">{row.nextDate ? `${row.nextDate} ${deliveryStatus(row.nextStatus, t)}` : t('admin.customers.none')}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
      <h2 className="text-xl font-semibold">{t('admin.customers.leads')}</h2>
      {leads.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.leadEmpty')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.area')}</th>
              <th className="py-2">{t('admin.customers.status')}</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2 pe-3">{row.area}</td>
                <td className="py-2">
                  <StatusPill label={t('admin.customers.outOfZone')} tone="amber" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' }) {
  const color = tone === 'green' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900';
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>;
}

function deliveryStatus(status: string | null, translate: (key: MessageKey) => string): string {
  const keys: Record<string, MessageKey> = {
    SCHEDULED: 'admin.delivery.scheduled',
    SKIPPED: 'admin.delivery.skipped',
    MISSED: 'admin.delivery.missed',
    OUT: 'admin.delivery.out',
    DELIVERED: 'admin.delivery.delivered',
    FAILED: 'admin.delivery.failed',
  };
  const key = status ? keys[status] : undefined;
  return key ? translate(key) : '';
}
