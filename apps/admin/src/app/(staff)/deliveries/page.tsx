'use client';

import type { MessageKey } from '@zk/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t('admin.deliveries.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('admin.deliveries.subtitle')}</p>
        </div>
        {canWrite ? (
          <Button onClick={() => void markHoliday()}>{holiday ? t('admin.deliveries.clearHoliday') : t('admin.deliveries.markHoliday')}</Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(schedule?.days ?? []).map((day) => {
          const selected = day.date === date;
          const parts = dayParts(day.date, locale);
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setDate(day.date)}
              className={`min-w-28 rounded-lg border px-3 py-2 text-start ${selected ? 'border-primary bg-primary/5' : 'bg-card'}`}
            >
              <span className="block text-xs text-muted-foreground">
                {parts.weekday} {parts.dayNum}
              </span>
              <span className="block text-lg font-semibold">{parts.count(day.pouches)}</span>
              <span className="block text-xs text-muted-foreground">{dayNote(day.date, schedule, t)}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border p-0.5">
          {(['MORNING', 'EVENING'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSlot(value)}
              className={`rounded px-3 py-1.5 text-sm ${slot === value ? 'bg-primary text-primary-foreground' : ''}`}
            >
              {t(value === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening')}
            </button>
          ))}
        </div>
        <input
          className="h-9 min-w-56 rounded-md border bg-background px-3 text-sm"
          placeholder={t('admin.deliveries.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={zoneId} onChange={(event) => setZoneId(event.target.value)}>
          <option value="">{t('admin.deliveries.allZones')}</option>
          {(schedule?.zones ?? []).map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </select>
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t('admin.deliveries.allStatuses')}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(statusKey(value))}
            </option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.deliveries.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 pe-3 font-medium">{t('admin.form.name')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.deliveries.address')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.customers.zone')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.customers.qty')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.deliveries.rider')}</th>
              <th className="py-2 font-medium">{t('admin.customers.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">
                  <span className="block font-medium">{row.customer}</span>
                  <span className="text-xs text-muted-foreground">{row.phone}</span>
                </td>
                <td className="py-2 pe-3">{row.address}</td>
                <td className="py-2 pe-3">{row.zone}</td>
                <td className="py-2 pe-3">
                  {row.qty} <span className="text-muted-foreground">{row.unit}</span>
                </td>
                <td className="py-2 pe-3">
                  {canWrite && row.status === 'SCHEDULED' ? (
                    <select
                      className="h-8 rounded-md border bg-background px-2 text-sm"
                      value={row.riderId ?? ''}
                      onChange={(event) => void assign(row.id, event.target.value || null)}
                    >
                      <option value="">{t('admin.deliveries.unassigned')}</option>
                      {(schedule?.riders ?? [])
                        .filter((rider) => rider.zoneIds.includes(row.zoneId) || rider.id === row.riderId)
                        .map((rider) => (
                          <option key={rider.id} value={rider.id}>
                            {rider.name}
                          </option>
                        ))}
                    </select>
                  ) : (
                    (row.rider ?? t('admin.deliveries.unassigned'))
                  )}
                </td>
                <td className="py-2">
                  <StatusPill label={t(statusKey(row.status))} status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusPill({ label, status }: { label: string; status: string }) {
  const tone =
    status === 'DELIVERED'
      ? 'bg-emerald-100 text-emerald-800'
      : status === 'FAILED' || status === 'MISSED'
        ? 'bg-red-100 text-red-800'
        : status === 'OUT'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-sky-100 text-sky-800';
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

function dayNote(date: string, schedule: Schedule | null, translate: (key: MessageKey) => string): string {
  if (schedule?.holidays.includes(date)) {
    return translate('admin.deliveries.holiday');
  }
  if (date === schedule?.today) {
    return translate('admin.deliveries.today');
  }
  return '\u00a0';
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
