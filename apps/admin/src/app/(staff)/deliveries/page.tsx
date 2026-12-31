'use client';

import type { MessageKey } from '@zk/i18n';
import { Calendar, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DeliveriesTabs } from '@/components/deliveries-tabs';
import { PageHeader, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';
import { usePaged } from '@/components/kit';

type Day = { date: string; pouches: number };
type Zone = { id: string; name: string };
type Rider = { id: string; name: string; zoneIds: string[] };
type Row = {
  id: string;
  date: string;
  slot: 'MORNING' | 'EVENING';
  customer: string;
  phone: string;
  address: string;
  zone: string;
  zoneId: string;
  qty: number;
  unit: string;
  riderId: string | null;
  rider: string | null;
  status: string;
};

type Schedule = {
  today: string;
  holidays: string[];
  days: Day[];
  zones: Zone[];
  riders: Rider[];
  rows: Row[];
};

const STATUSES = ['SCHEDULED', 'OUT', 'DELIVERED', 'FAILED', 'MISSED'] as const;

export default function DeliveriesPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [zoneId, setZoneId] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    void (async () => {
      const response = await call('/deliveries');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isSchedule(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setSchedule(body);
      setDate((current) => current || body.today);
    })();
  }, [call, locale, reload]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (schedule?.rows ?? []).filter((row) => {
      if (row.date !== date || row.slot !== slot) {
        return false;
      }
      if (zoneId && row.zoneId !== zoneId) {
        return false;
      }
      if (status && row.status !== status) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return `${row.customer} ${row.address} ${row.phone}`.toLowerCase().includes(needle);
    });
  }, [schedule, date, slot, zoneId, status, query]);

  async function markHoliday(): Promise<void> {
    if (!schedule || !date) {
      return;
    }
    const marked = !schedule.holidays.includes(date);
    const response = await call('/deliveries/holidays', {
      method: 'POST',
      body: JSON.stringify({ date, marked }),
    });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setReload((current) => current + 1);
  }

  async function assign(id: string, riderId: string | null): Promise<void> {
    const response = await call(`/deliveries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ riderId }),
    });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setReload((current) => current + 1);
  }

  const holiday = schedule?.holidays.includes(date) ?? false;
  const slotLabel = t(slot === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening').toLowerCase();
  const heading = date
    ? `${longDate(date, locale)} · ${slotLabel} · ${new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB').format(rows.length)} ${t('admin.deliveries.deliveries')}`
    : '';

  function exportRows(): void {
    const header = [t('admin.form.name'), t('admin.deliveries.address'), t('admin.customers.zone'), t('admin.customers.qty'), t('admin.deliveries.rider'), t('admin.customers.status')];
    const lines = rows.map((row) => [row.customer, row.address, row.zone, `${row.qty} × ${row.unit}`, row.rider ?? t('admin.deliveries.unassigned'), t(statusKey(row.status))]);
    const csv = [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `deliveries-${date || 'schedule'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const page = usePaged(rows);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('admin.deliveries.title')} lead={t('admin.deliveries.subtitle')}>
        {canWrite ? (
          <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={() => void markHoliday()}>
            <Calendar className="size-4" aria-hidden="true" />
            {holiday ? t('admin.deliveries.clearHoliday') : t('admin.deliveries.markHoliday')}
          </Button>
        ) : null}
        <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={exportRows}>
          {t('admin.deliveries.export')}
        </Button>
      </PageHeader>
      <DeliveriesTabs active="/deliveries" />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex gap-3 overflow-x-auto">
        {(schedule?.days ?? []).map((day) => {
          const selected = day.date === date;
          const parts = dayParts(day.date, locale);
          const note = dayNote(day.date, schedule, t);
          const today = day.date === schedule?.today;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setDate(day.date)}
              className={`min-w-[8.5rem] flex-1 rounded-2xl border px-3 py-3 text-start ${selected ? 'border-[#D7EBDD] bg-[#EAF5EE]' : 'border-[#E2E9E5] bg-white'}`}
            >
              <span className="block text-xs text-[#4A5A52]">{parts.weekday} {parts.dayNum}</span>
              <span className="mt-1 block text-2xl font-semibold tracking-tight text-[#0E2218]">{parts.count(day.pouches)}</span>
              <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${today ? 'bg-[#0E2218] text-white' : schedule && day.date === nextDate(schedule.today) ? 'bg-[#EEF1EF] text-[#4A5A52]' : 'bg-[#E7F6EC] text-[#17803D]'}`}>
                {note}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-[#E8EEEA] p-1">
          {(['MORNING', 'EVENING'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSlot(value)}
              className={`rounded-lg px-4 py-1.5 text-sm ${slot === value ? 'bg-white font-medium text-[#0E2218] shadow-sm' : 'text-[#4A5A52]'}`}
            >
              {t(value === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening')}
            </button>
          ))}
        </div>
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[#4A5A52]" aria-hidden="true" />
          <input
            className="h-10 w-full rounded-xl border border-[#E2E9E5] bg-white ps-9 pe-3 text-sm outline-none focus:border-[#00803A]"
            placeholder={t('admin.deliveries.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-[#4A5A52]">
          {t('admin.deliveries.zoneLabel')}:
          <select className="h-10 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]" value={zoneId} onChange={(event) => setZoneId(event.target.value)} aria-label={t('admin.deliveries.zoneLabel')}>
            <option value="">{t('admin.deliveries.all')}</option>
            {(schedule?.zones ?? []).map((zone) => (
              <option key={zone.id} value={zone.id}>{zone.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-[#4A5A52]">
          {t('admin.deliveries.statusLabel')}:
          <select className="h-10 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]" value={status} onChange={(event) => setStatus(event.target.value)} aria-label={t('admin.deliveries.statusLabel')}>
            <option value="">{t('admin.deliveries.all')}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{t(statusKey(value))}</option>
            ))}
          </select>
        </label>
      </div>
      <section className={panel}>
        <h2 className="text-base font-semibold text-[#0E2218]">{heading}</h2>
        {rows.length === 0 ? <p className="mt-4 text-sm text-[#4A5A52]">{t('admin.deliveries.empty')}</p> : null}
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[#4A5A52]">
                <th className="py-3 pe-3 font-medium">{t('admin.form.name')}</th>
                <th className="py-3 pe-3 font-medium">{t('admin.deliveries.address')}</th>
                <th className="py-3 pe-3 font-medium">{t('admin.customers.zone')}</th>
                <th className="py-3 pe-3 font-medium">{t('admin.deliveries.qty')}</th>
                <th className="py-3 pe-3 font-medium">{t('admin.deliveries.rider')}</th>
                <th className="py-3 font-medium">{t('admin.customers.status')}</th>
              </tr>
            </thead>
            <tbody>
              {page.shown.map((row) => (
                <tr key={row.id} className="border-t border-[#EEF2F0]">
                  <td className="py-3.5 pe-3 font-medium text-[#0E2218]">{row.customer}</td>
                  <td className="py-3.5 pe-3 text-[#4A5A52]">{row.address}</td>
                  <td className="py-3.5 pe-3">{row.zone}</td>
                  <td className="py-3.5 pe-3">{row.qty} × {row.unit}</td>
                  <td className="py-3.5 pe-3">
                    {canWrite && row.status === 'SCHEDULED' ? (
                      <select
                        className="h-8 max-w-40 bg-transparent text-sm outline-none"
                        value={row.riderId ?? ''}
                        onChange={(event) => void assign(row.id, event.target.value || null)}
                        aria-label={t('admin.deliveries.rider')}
                      >
                        <option value="">{t('admin.deliveries.unassigned')}</option>
                        {(schedule?.riders ?? [])
                          .filter((rider) => rider.zoneIds.includes(row.zoneId) || rider.id === row.riderId)
                          .map((rider) => (
                            <option key={rider.id} value={rider.id}>{rider.name}</option>
                          ))}
                      </select>
                    ) : (
                      (row.rider ?? '—')
                    )}
                  </td>
                  <td className="py-3.5">
                    <StatusPill label={t(statusKey(row.status))} status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {page.pager}
        </div>
      </section>
    </div>
  );
}

function StatusPill({ label, status }: { label: string; status: string }) {
  const tone =
    status === 'DELIVERED' || status === 'SCHEDULED'
      ? 'bg-[#E7F6EC] text-[#17803D]'
      : status === 'FAILED' || status === 'MISSED'
        ? 'bg-[#FDECEC] text-[#DC2626]'
        : status === 'OUT'
          ? 'bg-[#FEF4D8] text-[#B45309]'
          : 'bg-[#EEF2FF] text-[#4F46E5]';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{label}</span>;
}

function dayNote(date: string, schedule: Schedule | null, translate: (key: MessageKey) => string): string {
  if (schedule?.holidays.includes(date)) {
    return translate('admin.deliveries.holiday');
  }
  if (date === schedule?.today) {
    return translate('admin.deliveries.today');
  }
  if (schedule && date === nextDate(schedule.today)) {
    return translate('admin.deliveries.locked');
  }
  return translate('admin.deliveries.open');
}

function nextDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function longDate(iso: string, locale: 'en' | 'ur'): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function statusKey(status: string): MessageKey {
  const keys: Record<string, MessageKey> = {
    SCHEDULED: 'admin.delivery.scheduled',
    OUT: 'admin.delivery.out',
    DELIVERED: 'admin.delivery.delivered',
    FAILED: 'admin.delivery.failed',
    MISSED: 'admin.delivery.missed',
  };
  return keys[status] ?? 'admin.delivery.scheduled';
}

function dayParts(iso: string, locale: 'en' | 'ur'): { weekday: string; dayNum: string; count: (value: number) => string } {
  const date = new Date(`${iso}T00:00:00.000Z`);
  const tag = locale === 'ur' ? 'ur-PK' : 'en-GB';
  return {
    weekday: new Intl.DateTimeFormat(tag, { weekday: 'short', timeZone: 'UTC' }).format(date),
    dayNum: new Intl.DateTimeFormat(tag, { day: 'numeric', timeZone: 'UTC' }).format(date),
    count: (value) => new Intl.NumberFormat(tag).format(value),
  };
}

function isSchedule(value: unknown): value is Schedule {
  return typeof value === 'object' && value !== null && 'days' in value && 'rows' in value;
}
