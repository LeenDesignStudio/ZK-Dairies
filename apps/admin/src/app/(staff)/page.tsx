'use client';

import { navFor } from '@zk/shared';
import { Bell, Truck } from 'lucide-react';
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

type Stop = {
  date: string;
  slot: string;
  zone: string;
  qty: number;
  status: string;
  rider: string;
};

type ZoneLine = {
  zone: string;
  riders: number;
  pouches: number;
  delivered: number;
  late: number;
};

type Book = {
  id: string;
  phone: string;
  zone: string;
  product: string;
  status: string;
  startDate: string;
};

type Attention = {
  proofs: number;
  chats: number;
  overdue: number;
  leads: number;
  paused: number;
  joined: number;
};

type Change = {
  id: string;
  name: string;
  phone: string;
  qtyPerDay: number;
  slot: string;
  status: string;
  source: string;
  at: string;
};

type Chiller = { location: string; temperature: string; limit: string };

function karachiHour(now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(now);
  return Number(hour);
}

const MORNING_END = 12 * 60;

function karachiMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

function weekStart(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 6);
  return date.toISOString().slice(0, 10);
}

function stopsOf(body: unknown): Stop[] {
  if (typeof body !== 'object' || body === null || !('rows' in body) || !Array.isArray(body.rows)) {
    return [];
  }
  return body.rows.flatMap((row) => {
    if (typeof row !== 'object' || row === null) {
      return [];
    }
    const record = row as Record<string, unknown>;
    if (typeof record.date !== 'string' || typeof record.zone !== 'string' || typeof record.slot !== 'string') {
      return [];
    }
    return [{
      date: record.date,
      slot: record.slot,
      zone: record.zone,
      qty: typeof record.qty === 'number' ? record.qty : 0,
      status: typeof record.status === 'string' ? record.status : '',
      rider: typeof record.rider === 'string' ? record.rider : '',
    }];
  });
}

function byZone(stops: Stop[], slot: string, nowMinutes: number): ZoneLine[] {
  const zones = new Map<string, { zone: string; riders: Set<string>; pouches: number; delivered: number }>();
  for (const stop of stops) {
    if (stop.slot !== slot) {
      continue;
    }
    const current = zones.get(stop.zone) ?? { zone: stop.zone, riders: new Set<string>(), pouches: 0, delivered: 0 };
    if (stop.rider.length > 0) {
      current.riders.add(stop.rider);
    }
    current.pouches += stop.qty;
    if (stop.status === 'DELIVERED') {
      current.delivered += stop.qty;
    }
    zones.set(stop.zone, current);
  }
  const behind = slot === 'MORNING' && nowMinutes > MORNING_END ? nowMinutes - MORNING_END : 0;
  return [...zones.values()].map((zone) => ({
    zone: zone.zone,
    riders: zone.riders.size,
    pouches: zone.pouches,
    delivered: zone.delivered,
    late: zone.delivered < zone.pouches ? behind : 0,
  }));
}

export default function HomePage() {
  const { session, call } = useSession();
  const { locale, t } = useLocale();
  const [today, setToday] = useState<Today | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [attention, setAttention] = useState<Attention>({ proofs: 0, chats: 0, overdue: 0, leads: 0, paused: 0, joined: 0 });
  const [chiller, setChiller] = useState<Chiller | null>(null);
  const [error, setError] = useState('');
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
      setError('');
      const next: Attention = { proofs: 0, chats: 0, overdue: 0, leads: 0, paused: 0, joined: 0 };
      if (session?.user.permissions.includes('deliveries.read')) {
        const deliveries = await call('/deliveries');
        const table: unknown = await deliveries.json().catch(() => null);
        if (deliveries.ok) {
          setStops(stopsOf(table).filter((stop) => stop.date === report.date));
        }
      }
      if (session?.user.permissions.includes('support.read')) {
        const customers = await call('/customers');
        const list: unknown = await customers.json().catch(() => null);
        if (customers.ok) {
          setChanges(changesOf(list));
          setBooks(booksOf(list));
          next.leads = countList(list, 'leads');
          next.paused = pausedOf(list);
          next.joined = joinedOf(list, weekStart(report.date));
        }
        const inbox = await call('/support');
        const waiting: unknown = await inbox.json().catch(() => null);
        if (inbox.ok) {
          next.chats = countList(waiting, 'waiting');
        }
      }
      if (session?.user.permissions.includes('billing.read')) {
        const billing = await call('/billing');
        const board: unknown = await billing.json().catch(() => null);
        if (billing.ok) {
          next.proofs = pendingOf(board);
        }
        const aging = await call(`/reports/aging?from=${report.date}&to=${report.date}`);
        const aged: unknown = await aging.json().catch(() => null);
        if (aging.ok) {
          next.overdue = overdueOf(aged);
        }
      }
      if (session?.user.permissions.includes('inventory.read')) {
        const stock = await call(`/inventory?date=${report.date}`);
        const board: unknown = await stock.json().catch(() => null);
        if (stock.ok) {
          setChiller(chillerOf(board));
        }
      }
      setAttention(next);
    })();
  }, [call, locale, session]);

  if (!session || !today) {
    return error ? <p className="text-sm text-destructive">{error}</p> : null;
  }

  const nowMinutes = karachiMinutes(new Date());
  const morning = byZone(stops, 'MORNING', nowMinutes);
  const morningCount = stops.filter((stop) => stop.slot === 'MORNING').reduce((sum, stop) => sum + stop.qty, 0);
  const eveningCount = stops.filter((stop) => stop.slot === 'EVENING').reduce((sum, stop) => sum + stop.qty, 0);
  const deliveredQty = stops.filter((stop) => stop.status === 'DELIVERED').reduce((sum, stop) => sum + stop.qty, 0);
  const missedQty = stops.filter((stop) => stop.status === 'MISSED').reduce((sum, stop) => sum + stop.qty, 0);
  const failedQty = stops.filter((stop) => stop.status === 'FAILED').reduce((sum, stop) => sum + stop.qty, 0);
  const planned = morningCount + eveningCount;
  const morningDelivered = stops.filter((stop) => stop.slot === 'MORNING' && stop.status === 'DELIVERED').reduce((sum, stop) => sum + stop.qty, 0);
  const share = morningCount === 0 ? 0 : Math.round((morningDelivered / morningCount) * 100);
  const first = session.user.name.split(' ')[0] ?? session.user.name;
  const canDispatch = navFor(session.user.roles).some((item) => item.href === '/dispatch');
  const canSupport = session.user.permissions.includes('support.read');
  const canBilling = session.user.permissions.includes('billing.read');
  const canDeliveries = session.user.permissions.includes('deliveries.read');
  const canInventory = session.user.permissions.includes('inventory.read');
  const run = hour < 14 ? t('admin.home.runMorning') : t('admin.home.runEvening');
  const count = (value: number) => new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB').format(value);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold tracking-tight text-[#0E2218]">{greeting}, {first}</h1>
          <p className="mt-1 text-sm text-[#4A5A52]">{dateLabel} · {run}</p>
        </div>
        {canDispatch ? (
          <Link href="/dispatch" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#00803A] px-4 text-sm font-medium text-white">
            <Truck className="size-4" aria-hidden="true" />
            {t('admin.home.openDispatch')}
          </Link>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat href={canDeliveries ? '/deliveries' : undefined} label={t('admin.home.deliveriesToday')} value={count(planned || today.delivered + today.failed + today.missed)} detail={`${count(morningCount)} ${t('admin.home.morningSlot').toLowerCase()} · ${count(eveningCount)} ${t('admin.home.eveningSlot').toLowerCase()}`} />
        <Stat href={canDeliveries ? '/deliveries' : undefined} label={t('admin.home.deliveredSoFar')} value={count(deliveredQty || today.delivered)} detail={`${share}% ${t('admin.home.ofRun')}`} valueClass="text-[#16A34A]" />
        <Stat href={canSupport ? '/customers' : undefined} label={t('admin.home.subscribers')} value={count(today.active)} detail={`+${count(attention.joined)} ${t('admin.home.thisWeek')} · ${count(attention.paused)} ${t('admin.home.pausedCount')}`} />
        <Stat href={canDeliveries ? '/deliveries' : undefined} label={t('admin.home.failed')} value={count((failedQty + missedQty) || (today.failed + today.missed))} detail={`${count(missedQty || today.missed)} ${t('admin.home.notHome')} · ${count(failedQty || today.failed)} ${t('admin.home.reported')}`} valueClass="text-[#D97706]" />
        <Stat href={canSupport ? '/support' : undefined} label={t('admin.home.tickets')} value={count(today.openTickets)} detail={`${count(attention.chats)} ${t('admin.home.waitingPerson')}`} />
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(16rem,22rem)]">
        <section className="rounded-2xl border border-[#E2E9E5] bg-white px-5 py-4">
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.home.byZone')} · <span className="font-semibold lowercase">{t('admin.home.morningSlot')}</span></h2>
          {morning.length === 0 ? <p className="mt-4 text-sm text-[#4A5A52]">{t('admin.home.empty')}</p> : (
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-[#4A5A52]">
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
                  const done = zone.pouches === 0 ? 0 : Math.round((zone.delivered / zone.pouches) * 100);
                  const clear = zone.late === 0;
                  return (
                    <tr key={zone.zone} className="border-t border-[#EEF2F0]">
                      <td className="py-3.5 pe-3 font-medium text-[#0E2218]">
                        {canDeliveries ? <Link className="hover:text-[#00803A]" href="/deliveries">{zone.zone}</Link> : zone.zone}
                      </td>
                      <td className="py-3.5 pe-3">{zone.riders}</td>
                      <td className="py-3.5 pe-3">{count(zone.pouches)}</td>
                      <td className="py-3.5 pe-3">
                        <span className="block h-2 w-36 overflow-hidden rounded-full bg-[#E6EEE9]">
                          <span className={`block h-full rounded-full ${clear ? 'bg-[#00803A]' : 'bg-[#E09A2B]'}`} style={{ width: `${Math.max(done, clear ? done : 8)}%` }} />
                        </span>
                      </td>
                      <td className="py-3.5">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${clear ? 'bg-[#E7F6EC] text-[#17803D]' : 'bg-[#FEF4D8] text-[#B45309]'}`}>
                          {clear ? t('admin.home.onTime') : `${zone.late} ${t('admin.home.minLate')}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
        <section className="rounded-2xl border border-[#E2E9E5] bg-white px-5 py-4">
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.home.attention')}</h2>
          <ul className="mt-2 text-sm text-[#0E2218]">
            <AttentionRow href={canBilling ? '/billing' : undefined} label={t('admin.home.proofs')} value={count(attention.proofs)} />
            <AttentionRow href={canSupport ? '/support' : undefined} label={t('admin.home.chatsWaiting')} value={count(attention.chats)} />
            <AttentionRow href={canBilling ? '/billing' : undefined} label={t('admin.home.invoicesOverdue')} value={count(attention.overdue)} />
            <AttentionRow href={canSupport ? '/customers' : undefined} label={t('admin.home.leadsOutside')} value={count(attention.leads)} />
          </ul>
          {chiller ? (
            canInventory ? (
              <Link href="/inventory" className="mt-4 flex items-center gap-2 rounded-xl border border-[#F6C7C7] bg-[#FFF5F5] px-3 py-2.5 text-sm text-[#DC2626]">
                <Bell className="size-4 shrink-0" aria-hidden="true" />
                <span>{t('admin.home.chiller')} {chiller.location} {t('admin.home.atWord')} {chiller.temperature} °C ({t('admin.home.limit')} {chiller.limit} °C)</span>
              </Link>
            ) : (
              <p className="mt-4 flex items-center gap-2 rounded-xl border border-[#F6C7C7] bg-[#FFF5F5] px-3 py-2.5 text-sm text-[#DC2626]">
                <Bell className="size-4 shrink-0" aria-hidden="true" />
                <span>{t('admin.home.chiller')} {chiller.location} {t('admin.home.atWord')} {chiller.temperature} °C ({t('admin.home.limit')} {chiller.limit} °C)</span>
              </p>
            )
          ) : null}
        </section>
      </div>
      <section className="mt-4 rounded-2xl border border-[#E2E9E5] bg-white px-5 py-4">
        <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.home.latest')}</h2>
        {changes.length === 0 ? <p className="mt-4 text-sm text-[#4A5A52]">{t('admin.home.empty')}</p> : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-[#4A5A52]">
              <tr>
                <th className="py-2 pe-3 font-medium">{t('admin.home.time')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.home.customer')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.home.change')}</th>
                <th className="py-2 font-medium">{t('admin.home.channel')}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.id} className="border-t border-[#EEF2F0]">
                  <td className="py-3 pe-3 text-[#4A5A52]">{timeLabel(change.at, locale)}</td>
                  <td className="py-3 pe-3 font-medium text-[#0E2218]">
                    {canSupport && books.some((row) => row.phone === change.phone) ? (
                      <Link className="hover:text-[#00803A]" href={`/customers/${books.find((row) => row.phone === change.phone)?.id ?? ''}`}>{change.name}</Link>
                    ) : change.name}
                  </td>
                  <td className="py-3 pe-3">{changeLine(change, books, t)}</td>
                  <td className="py-3">
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-xs font-medium text-[#4F46E5]">{channelLabel(change.source)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function changeLine(change: Change, books: Book[], translate: (key: 'admin.home.pausedLine' | 'admin.home.registered' | 'admin.home.slotChanged' | 'admin.home.morningSlot' | 'admin.home.eveningSlot') => string): string {
  const slot = change.slot === 'EVENING' ? translate('admin.home.eveningSlot').toLowerCase() : translate('admin.home.morningSlot').toLowerCase();
  const book = books.find((row) => row.phone === change.phone);
  if (change.status === 'PAUSED') {
    return translate('admin.home.pausedLine');
  }
  if (book) {
    return `${translate('admin.home.registered')} · ${book.zone} · ${change.qtyPerDay} × ${book.product} ${slot}`;
  }
  return `${change.qtyPerDay} · ${slot}`;
}

function booksOf(body: unknown): Book[] {
  if (typeof body !== 'object' || body === null || !('subscriptions' in body) || !Array.isArray(body.subscriptions)) {
    return [];
  }
  return body.subscriptions.flatMap((row) => {
    if (typeof row !== 'object' || row === null) {
      return [];
    }
    const record = row as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.phone !== 'string' || typeof record.zone !== 'string' || typeof record.product !== 'string') {
      return [];
    }
    return [{
      id: record.id,
      phone: record.phone,
      zone: record.zone,
      product: record.product,
      status: typeof record.status === 'string' ? record.status : '',
      startDate: typeof record.startDate === 'string' ? record.startDate : '',
    }];
  });
}

function pausedOf(body: unknown): number {
  return booksOf(body).filter((row) => row.status === 'PAUSED').length;
}

function joinedOf(body: unknown, from: string): number {
  return booksOf(body).filter((row) => row.startDate >= from).length;
}

function countList(body: unknown, key: string): number {
  if (typeof body !== 'object' || body === null) {
    return 0;
  }
  const record = body as Record<string, unknown>;
  const value = record[key];
  return Array.isArray(value) ? value.length : 0;
}

function pendingOf(body: unknown): number {
  if (typeof body !== 'object' || body === null || !('payments' in body) || !Array.isArray(body.payments)) {
    return 0;
  }
  return body.payments.filter((row) => typeof row === 'object' && row !== null && 'status' in row && row.status === 'PENDING').length;
}

function overdueOf(body: unknown): number {
  if (typeof body !== 'object' || body === null || !('rows' in body) || !Array.isArray(body.rows)) {
    return 0;
  }
  return body.rows.reduce((total, row) => {
    if (typeof row !== 'object' || row === null) {
      return total;
    }
    const record = row as Record<string, unknown>;
    if (record.bucket === '0-7' || typeof record.count !== 'number') {
      return total;
    }
    return total + record.count;
  }, 0);
}

function changesOf(body: unknown): Change[] {
  if (typeof body !== 'object' || body === null || !('changes' in body) || !Array.isArray(body.changes)) {
    return [];
  }
  return body.changes.flatMap((row) => {
    if (typeof row !== 'object' || row === null) {
      return [];
    }
    const record = row as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string' || typeof record.at !== 'string') {
      return [];
    }
    return [{
      id: record.id,
      name: record.name,
      phone: typeof record.phone === 'string' ? record.phone : '',
      qtyPerDay: typeof record.qtyPerDay === 'number' ? record.qtyPerDay : 0,
      slot: typeof record.slot === 'string' ? record.slot : 'MORNING',
      status: typeof record.status === 'string' ? record.status : '',
      source: typeof record.source === 'string' ? record.source : '',
      at: record.at,
    }];
  });
}

function chillerOf(body: unknown): Chiller | null {
  if (typeof body !== 'object' || body === null || !('alerts' in body) || !Array.isArray(body.alerts) || body.alerts.length === 0) {
    return null;
  }
  const first = body.alerts[0];
  if (typeof first !== 'object' || first === null) {
    return null;
  }
  const record = first as Record<string, unknown>;
  const range = 'range' in body && typeof body.range === 'object' && body.range !== null ? body.range as Record<string, unknown> : null;
  if (typeof record.temperature !== 'string') {
    return null;
  }
  return {
    location: typeof record.location === 'string' && record.location.length > 0 ? record.location : '',
    temperature: record.temperature,
    limit: typeof range?.max === 'number' ? String(range.max) : '',
  };
}

function AttentionRow({ label, value, href }: { label: string; value: string; href?: string }) {
  const row = (
    <>
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </>
  );
  if (!href) {
    return <li className="flex items-center justify-between gap-3 border-b border-[#F3F6F4] py-3 last:border-0">{row}</li>;
  }
  return (
    <li className="border-b border-[#F3F6F4] last:border-0">
      <Link href={href} className="flex items-center justify-between gap-3 py-3 hover:text-[#00803A]">{row}</Link>
    </li>
  );
}

function timeLabel(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(date);
}

function channelLabel(source: string): string {
  if (source === 'WHATSAPP') {
    return 'WhatsApp';
  }
  if (source === 'APP') {
    return 'App';
  }
  if (source === 'ADMIN') {
    return 'Admin';
  }
  return source.length > 0 ? source : '—';
}

function Stat({ label, value, detail, valueClass, href }: { label: string; value: string; detail?: string; valueClass?: string; href?: string }) {
  const card = (
    <article className="rounded-2xl border border-[#E2E9E5] bg-white p-4">
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tracking-tight ${valueClass ?? 'text-[#0E2218]'}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs text-[#4A5A52]">{detail}</p> : null}
    </article>
  );
  if (!href) {
    return card;
  }
  return <Link href={href} className="block rounded-2xl hover:ring-2 hover:ring-[#00803A]/30">{card}</Link>;
}
