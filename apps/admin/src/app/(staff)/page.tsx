'use client';

import { formatPaisa, navFor } from '@zk/shared';
import { Truck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Today = {
  date: string;
  delivered: number;
  failed: number;
  missed: number;
  active: number;
  outstanding: number;
  openTickets: number;
};

type DeliveryRow = {
  zone: string;
  slot: string;
  rider: string;
  delivered: number;
  failed: number;
  missed: number;
};

type ZoneLine = {
  zone: string;
  riders: number;
  pouches: number;
  delivered: number;
};

function karachiHour(now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(now);
  return Number(hour);
}

function linesOf(body: unknown): DeliveryRow[] {
  if (typeof body !== 'object' || body === null || !('rows' in body) || !Array.isArray(body.rows)) {
    return [];
  }
  return body.rows.flatMap((row) => {
    if (typeof row !== 'object' || row === null) {
      return [];
    }
    const record = row as Record<string, unknown>;
    if (typeof record.zone !== 'string' || typeof record.slot !== 'string' || typeof record.rider !== 'string') {
      return [];
    }
    return [{
      zone: record.zone,
      slot: record.slot,
      rider: record.rider,
      delivered: typeof record.delivered === 'number' ? record.delivered : 0,
      failed: typeof record.failed === 'number' ? record.failed : 0,
      missed: typeof record.missed === 'number' ? record.missed : 0,
    }];
  });
}

function byZone(rows: DeliveryRow[], slot: string): ZoneLine[] {
  const zones = new Map<string, { zone: string; riders: Set<string>; pouches: number; delivered: number }>();
  for (const row of rows) {
    if (row.slot !== slot) {
      continue;
    }
    const current = zones.get(row.zone) ?? { zone: row.zone, riders: new Set<string>(), pouches: 0, delivered: 0 };
    current.riders.add(row.rider);
    current.delivered += row.delivered;
    current.pouches += row.delivered + row.failed + row.missed;
    zones.set(row.zone, current);
  }
  return [...zones.values()].map((zone) => ({
    zone: zone.zone,
    riders: zone.riders.size,
    pouches: zone.pouches,
    delivered: zone.delivered,
  }));
}

export default function HomePage() {
  const { session, call } = useSession();
  const { locale, t } = useLocale();
  const [today, setToday] = useState<Today | null>(null);
  const [rows, setRows] = useState<DeliveryRow[]>([]);
  const [error, setError] = useState('');
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const hour = karachiHour(new Date());
  const greeting = hour < 12 ? t('admin.home.morning') : hour < 17 ? t('admin.home.afternoon') : t('admin.home.evening');
  const dateLabel = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Karachi',
  }).format(new Date());

  useEffect(() => {
    void (async () => {
      const response = await call('/reports/today');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null || !('date' in body)) {
        setError(messageFrom(locale, body));
        return;
      }
      const report = body as Today;
      setToday(report);
      const deliveries = await call(`/reports/deliveries?from=${report.date}&to=${report.date}`);
      const table: unknown = await deliveries.json().catch(() => null);
      if (deliveries.ok) {
        setRows(linesOf(table));
      }
    })();
  }, [call, locale]);

  if (!session || !today) {
    return error ? <p className="text-sm text-destructive">{error}</p> : null;
  }

  const morning = byZone(rows, 'MORNING');
  const evening = byZone(rows, 'EVENING');
  const morningCount = rows.filter((row) => row.slot === 'MORNING').reduce((sum, row) => sum + row.delivered + row.failed + row.missed, 0);
  const eveningCount = rows.filter((row) => row.slot === 'EVENING').reduce((sum, row) => sum + row.delivered + row.failed + row.missed, 0);
  const recorded = today.delivered + today.failed + today.missed;
  const share = recorded === 0 ? 0 : Math.round((today.delivered / recorded) * 100);
  const first = session.user.name.split(' ')[0] ?? session.user.name;
  const canDispatch = navFor(session.user.roles).some((item) => item.href === '/dispatch');
  const run = hour < 14 ? t('admin.home.runMorning') : t('admin.home.runEvening');

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#0F1B2D]">{greeting}, {first}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{dateLabel} · {run}</p>
        </div>
        {canDispatch ? (
          <Link href="/dispatch" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2F6FED] px-4 text-sm font-medium text-white">
            <Truck className="size-4" aria-hidden="true" />
            {t('admin.home.openDispatch')}
          </Link>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label={t('admin.home.deliveriesToday')} value={String(recorded)} detail={`${morningCount} ${t('admin.home.morningSlot')} · ${eveningCount} ${t('admin.home.eveningSlot')}`} />
        <Stat label={t('admin.home.deliveredSoFar')} value={String(today.delivered)} detail={`${share}% ${t('admin.home.ofRun')}`} valueClass="text-[#16A34A]" />
        <Stat label={t('admin.home.subscribers')} value={String(today.active)} />
        <Stat label={t('admin.home.failed')} value={String(today.failed + today.missed)} valueClass="text-[#DC2626]" />
        <Stat label={t('admin.home.tickets')} value={String(today.openTickets)} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="rounded-2xl border border-[#E6E8EF] bg-white p-5">
          <h2 className="text-base font-semibold">{t('admin.home.byZone')} · {t('admin.home.morningSlot')}</h2>
          {morning.length === 0 ? <p className="mt-4 text-sm text-[#64748B]">{t('admin.home.empty')}</p> : (
            <table className="mt-4 w-full text-sm">
              <thead className="text-start text-[#64748B]">
                <tr>
                  <th className="py-2 pe-3 font-medium">{t('admin.customers.zone')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.home.riders')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.home.pouches')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.home.progress')}</th>
                  <th className="py-2 font-medium">{t('admin.customers.status')}</th>
                </tr>
              </thead>
              <tbody>
                {morning.map((zone) => {
                  const share = zone.pouches === 0 ? 0 : Math.round((zone.delivered / zone.pouches) * 100);
                  const clear = zone.delivered === zone.pouches;
                  return (
                    <tr key={zone.zone} className="border-t border-[#F1F3F8]">
                      <td className="py-3 pe-3 font-medium">{zone.zone}</td>
                      <td className="py-3 pe-3">{zone.riders}</td>
                      <td className="py-3 pe-3">{zone.pouches}</td>
                      <td className="py-3 pe-3">
                        <span className="block h-2 w-28 overflow-hidden rounded-full bg-[#E8EDF5]">
                          <span className={`block h-full rounded-full ${clear ? 'bg-[#2F6FED]' : 'bg-[#D97706]'}`} style={{ width: `${share}%` }} />
                        </span>
                      </td>
                      <td className="py-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-medium ${clear ? 'bg-[#E8F8EE] text-[#15803D]' : 'bg-[#FEF3C7] text-[#B45309]'}`}>
                          {clear ? t('admin.home.onTime') : t('admin.home.needsLook')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {evening.length > 0 ? <p className="mt-4 text-sm text-[#64748B]">{t('admin.home.eveningSlot')}: {evening.map((zone) => `${zone.zone} ${zone.delivered}`).join(' · ')}</p> : null}
        </section>
        <section className="rounded-2xl border border-[#E6E8EF] bg-white p-5">
          <h2 className="text-base font-semibold">{t('admin.home.attention')}</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li className="flex items-center justify-between gap-3">
              <span>{t('admin.home.tickets')}</span>
              <span className="font-semibold">{today.openTickets}</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>{t('admin.home.outstanding')}</span>
              <span className="font-semibold">{money(today.outstanding)}</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>{t('admin.home.failed')}</span>
              <span className="font-semibold">{today.failed + today.missed}</span>
            </li>
          </ul>
        </section>
      </div>
      <section className="mt-4 rounded-2xl border border-[#E6E8EF] bg-white p-5">
        <h2 className="text-base font-semibold">{t('admin.home.latest')}</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-start text-[#64748B]">
            <tr>
              <th className="py-2 pe-3 font-medium">{t('admin.home.time')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.home.customer')}</th>
              <th className="py-2 pe-3 font-medium">{t('admin.home.change')}</th>
              <th className="py-2 font-medium">{t('admin.home.channel')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="py-3 text-[#64748B]" colSpan={4}>{t('admin.home.empty')}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Stat({ label, value, detail, valueClass }: { label: string; value: string; detail?: string; valueClass?: string }) {
  return (
    <article className="rounded-2xl border border-[#E6E8EF] bg-white p-4">
      <p className="text-sm text-[#64748B]">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tracking-tight ${valueClass ?? 'text-[#0F1B2D]'}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-[#64748B]">{detail}</p> : null}
    </article>
  );
}
