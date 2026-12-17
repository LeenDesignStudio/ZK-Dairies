'use client';

import { LIVE_REFRESH_MS, formatRupees } from '@zk/shared';
import { useEffect, useMemo, useState } from 'react';
import { FleetTabs } from '@/components/fleet-header';
import { Notice, buttons } from '@/components/kit';
import { StreetMap, TONE, type MapRider, type MapZone, type RiderTone } from '@/components/street-map';
import { useLocale } from '@/lib/locale';
import { useAct, useCan, useWords } from '@/lib/page';
import { messageFrom, useSession } from '@/lib/session';

type Rider = {
  id: string;
  name: string;
  zones: { id: string; name: string }[];
  cashPaisa: number;
  lat: string | null;
  lng: string | null;
  at: string | null;
  delivered: number;
  failed: number;
  open: number;
  lateMinutes: number | null;
  customersTold: boolean;
};
type Zone = { id: string; name: string; active: boolean; polygon: unknown };

const LAHORE = { lat: 31.5204, lng: 74.3587 };
/** A rider whose phone has not reported for this long is shown as having no signal. */
const OFFLINE_AFTER_MS = 5 * 60_000;
const CLOCK_MS = 15_000;

const STATUS_TEXT: Record<RiderTone, string> = { onTime: 'text-[#14532D]', late: 'text-[#9A3412]', offline: 'text-[#4A5A52]' };

function corners(polygon: unknown): { lat: number; lng: number }[] {
  if (typeof polygon !== 'object' || polygon === null || !('coordinates' in polygon) || !Array.isArray(polygon.coordinates)) {
    return [];
  }
  const outer: unknown = polygon.coordinates[0];
  if (!Array.isArray(outer)) {
    return [];
  }
  return outer.flatMap((pair: unknown) =>
    Array.isArray(pair) && typeof pair[0] === 'number' && typeof pair[1] === 'number' ? [{ lng: pair[0], lat: pair[1] }] : [],
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase();
}

function toneOf(rider: Rider, now: number): RiderTone {
  if (rider.at === null || now - new Date(rider.at).getTime() > OFFLINE_AFTER_MS) {
    return 'offline';
  }
  return rider.lateMinutes === null ? 'onTime' : 'late';
}

export default function LiveMapPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const { w } = useWords();
  const canWrite = useCan('deliveries.write');
  const { busy, error: failed, act } = useAct();
  const [note, setNote] = useState('');
  const [riders, setRiders] = useState<Rider[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      const response = await call('/ops/zones');
      const body: unknown = await response.json().catch(() => null);
      if (active && response.ok && Array.isArray(body)) {
        setZones((body as Zone[]).filter((zone) => zone.active));
      }
    })();
    return () => {
      active = false;
    };
  }, [call]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const response = await call('/ops/live');
      const body: unknown = await response.json().catch(() => null);
      if (!active) {
        return;
      }
      if (!response.ok || !Array.isArray(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setRiders(body as Rider[]);
      setNow(Date.now());
    };
    void load();
    const timer = setInterval(() => void load(), LIVE_REFRESH_MS);
    const clock = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [call, locale]);

  const shownRiders = useMemo(
    () => (filter === null ? riders : riders.filter((rider) => rider.zones.some((zone) => zone.id === filter))),
    [riders, filter],
  );

  const mapZones = useMemo<MapZone[]>(() => {
    const lateZones = new Set(shownRiders.filter((rider) => toneOf(rider, now) === 'late').flatMap((rider) => rider.zones.map((zone) => zone.id)));
    return zones
      .filter((zone) => filter === null || zone.id === filter)
      .map((zone) => ({ id: zone.id, name: zone.name, points: corners(zone.polygon), tone: lateZones.has(zone.id) ? ('late' as const) : ('zone' as const) }));
  }, [zones, filter, shownRiders, now]);

  const pins = useMemo<MapRider[]>(
    () =>
      shownRiders.flatMap((rider) => {
        const lat = rider.lat === null ? Number.NaN : Number(rider.lat);
        const lng = rider.lng === null ? Number.NaN : Number(rider.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return [];
        }
        return [{ id: rider.id, lat, lng, initials: initials(rider.name), tone: toneOf(rider, now), title: rider.name }];
      }),
    [shownRiders, now],
  );

  const tell = async (rider: Rider) => {
    const sent = await act<{ told: number }>('POST', `/ops/riders/${rider.id}/delay`);
    if (sent) {
      setNote(w('ops.fleet.toldCount', { count: sent.told }));
      setRiders((rows) => rows.map((row) => (row.id === rider.id ? { ...row, customersTold: true } : row)));
    }
  };

  const ago = (iso: string): string => {
    const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    return seconds < 60
      ? t('admin.ops.secondsShort').replace('{n}', String(seconds))
      : t('admin.ops.minutesShort').replace('{n}', String(Math.round(seconds / 60)));
  };

  const statusLabel: Record<RiderTone, string> = { onTime: t('admin.ops.onTime'), late: t('admin.ops.late'), offline: t('admin.ops.noSignal') };
  const tabs = [{ id: null, name: t('admin.ops.allZones') }, ...zones.map((zone) => ({ id: zone.id, name: zone.name }))];

  return (
    <div className="flex h-[calc(100vh-4rem)] min-h-[640px] flex-col gap-5">
      <header className="flex items-center gap-2.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-[28px] font-bold text-[#0E2218]">{t('admin.ops.liveTitle')}</h1>
          <p className="text-sm text-[#4A5A52]">{t('admin.ops.liveSummary').replace('{count}', String(riders.length))}</p>
        </div>
        <div className="flex h-10 min-w-0 flex-1 rounded-[10px] bg-[#F1F5F3] p-[3px]" role="tablist" aria-label={t('admin.ops.zones')}>
          {tabs.map((tab) => {
            const selected = tab.id === filter;
            return (
              <button
                key={tab.id ?? 'all'}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`flex min-w-0 flex-1 items-center justify-center truncate rounded-lg px-2 text-[13px] ${selected ? 'bg-white font-semibold text-[#0E2218]' : 'text-[#4A5A52]'}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.name}
              </button>
            );
          })}
        </div>
      </header>
      <FleetTabs active="/map" />
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className="flex min-h-0 flex-1 gap-4">
        <StreetMap className="min-w-0 flex-1 border border-[#E2E9E5]" center={LAHORE} zones={mapZones} riders={pins} fitKey={filter ?? 'all'}>
          <div className="pointer-events-none absolute bottom-[15px] start-[15px] z-10 flex items-center gap-3.5 rounded-[10px] bg-white px-3 py-2.5">
            {(['onTime', 'late', 'offline'] as const).map((tone) => (
              <span key={tone} className="flex items-center gap-1.5 text-xs text-[#0E2218]">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: TONE[tone] }} />
                {statusLabel[tone]}
              </span>
            ))}
          </div>
        </StreetMap>
        <aside className="flex w-[330px] shrink-0 flex-col gap-2.5 overflow-y-auto rounded-[14px] border border-[#E2E9E5] bg-white p-4">
          <h2 className="text-base font-bold text-[#0E2218]">{t('admin.ops.riders')}</h2>
          {shownRiders.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.ops.empty')}</p> : null}
          {shownRiders.map((rider) => {
            const tone = toneOf(rider, now);
            const done = rider.delivered + rider.failed;
            const total = done + rider.open;
            const share = total === 0 ? 0 : Math.round((done / total) * 100);
            const stops = t('admin.ops.riderStops').replace('{done}', String(done)).replace('{total}', String(total));
            const cash = t('admin.ops.riderCash').replace('{amount}', formatRupees(rider.cashPaisa, locale).replace(/\.00$/, ''));
            const detail =
              tone === 'offline'
                ? rider.at
                  ? t('admin.ops.lastSeen').replace('{time}', ago(rider.at))
                  : t('admin.ops.noPing')
                : `${stops} · ${cash} · ${t('admin.ops.pingAgo').replace('{time}', ago(rider.at ?? new Date(now).toISOString()))}`;
            const zone = rider.zones.map((row) => row.name).join(', ');
            return (
              <article key={rider.id} className={`flex flex-col gap-1.5 rounded-xl border border-[#E2E9E5] p-3 ${tone === 'late' ? 'bg-[#FFF7ED]' : 'bg-white'}`}>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 truncate text-sm font-bold text-[#0E2218]">{zone ? `${rider.name} · ${zone}` : rider.name}</p>
                  <span className="flex-1" />
                  <p className={`shrink-0 text-xs font-semibold ${STATUS_TEXT[tone]}`}>{tone === 'late' && rider.lateMinutes !== null ? w('ops.fleet.late', { minutes: rider.lateMinutes }) : statusLabel[tone]}</p>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[3px] bg-[#E2E9E5]">
                  <div className="h-1.5 rounded-[3px]" style={{ width: `${share}%`, backgroundColor: TONE[tone] }} />
                </div>
                <p className="text-xs text-[#4A5A52]">{tone === 'late' && rider.customersTold ? `${stops} · ${w('ops.fleet.told')}` : detail}</p>
                {rider.lateMinutes !== null && !rider.customersTold && canWrite ? (
                  <button type="button" className={`${buttons.link} self-start text-xs`} disabled={busy} onClick={() => void tell(rider)}>{w('ops.fleet.tell')}</button>
                ) : null}
              </article>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
