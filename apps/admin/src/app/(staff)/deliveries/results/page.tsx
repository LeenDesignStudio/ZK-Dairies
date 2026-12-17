'use client';

import { useMemo, useState } from 'react';
import { DeliveriesTabs } from '@/components/deliveries-tabs';
import { Badge, DataTable, Notice, Segmented, buttons, control, type BadgeTone } from '@/components/kit';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { isoDaysAgo, useCan, useLoad, useWords } from '@/lib/page';
import { messageFrom, useSession } from '@/lib/session';
import { useLocale } from '@/lib/locale';

type Slot = 'MORNING' | 'EVENING';
type Stop = { id: string; position: number; customer: string; address: string; qty: number; unit: string; extras: { name: string; unit: string; qty: number }[]; status: string; reason: string | null };
type Route = { id: string; rider: string; zones: string[]; stops: Stop[] };
type Filter = 'ALL' | 'DELIVERED' | 'FAILED' | 'OPEN';
type Choice = { status: 'DELIVERED' | 'FAILED'; reason: string };

const resultTone: Record<string, BadgeTone> = { DELIVERED: 'success', FAILED: 'danger' };
const isOpen = (stop: Stop) => stop.status !== 'DELIVERED' && stop.status !== 'FAILED';

export default function RunResultsPage() {
  const { w, number, day } = useWords();
  const { call } = useSession();
  const { locale } = useLocale();
  const canWrite = useCan('deliveries.write');
  const [date, setDate] = useState(isoDaysAgo(0));
  const [slot, setSlot] = useState<Slot>('MORNING');
  const [routeId, setRouteId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: BadgeTone; text: string } | null>(null);
  const { data, error, reload } = useLoad<{ routes: Route[] }>(`/dispatch/manifests?date=${date}&slot=${slot}`);
  const routes = data?.routes ?? [];
  const route = routes.find((row) => row.id === routeId) ?? routes[0];

  const all = useMemo(() => routes.flatMap((row) => row.stops), [routes]);
  const count = (test: (stop: Stop) => boolean) => all.filter(test).length;
  const pending = Object.entries(choices).filter(([, choice]) => choice.status === 'DELIVERED' || choice.reason.trim());
  const shown = (route?.stops ?? []).filter((stop) =>
    filter === 'ALL' ? true : filter === 'OPEN' ? isOpen(stop) : stop.status === filter,
  );
  const qtyText = (stop: Stop) => [`${stop.qty} × ${stop.unit}`, ...stop.extras.map((extra) => extra.name)].join(' + ');
  const change = (stop: Stop, choice: Choice | null) =>
    setChoices((current) => {
      const next = { ...current };
      if (choice) {
        next[stop.id] = choice;
      } else {
        delete next[stop.id];
      }
      return next;
    });

  const save = async () => {
    setBusy(true);
    setNote(null);
    let saved = 0;
    const failed: string[] = [];
    for (const [id, choice] of pending) {
      const response = await call(`/dispatch/stops/${id}`, {
        method: 'POST',
        body: JSON.stringify({ status: choice.status, ...(choice.status === 'FAILED' ? { reason: choice.reason.trim() } : {}) }),
      }).catch(() => null);
      if (response?.ok) {
        saved += 1;
      } else {
        const name = all.find((stop) => stop.id === id)?.customer ?? '';
        failed.push(`${name} – ${messageFrom(locale, await response?.json().catch(() => null))}`);
      }
    }
    setBusy(false);
    setChoices({});
    setNote(
      failed.length === 0
        ? { tone: 'success', text: w('desk.res.saved', { count: number(saved) }) }
        : { tone: 'danger', text: w('desk.res.partial', { saved: number(saved), failed: number(failed.length), reason: failed[0] ?? '' }) },
    );
    await reload();
  };

  return (
    <div className="space-y-5">
      <PageHeader title={w('desk.res.title')} lead={w('desk.res.lead', { date: day(date, true), slot: w(slot === 'MORNING' ? 'desk.res.morning' : 'desk.res.evening') })}>
        <div className="w-40">
          <input type="date" className={control} aria-label={w('desk.res.date')} value={date} max={isoDaysAgo(0)} onChange={(event) => { setDate(event.target.value); setChoices({}); setRouteId(null); }} />
        </div>
        <div className="w-48">
          <Segmented value={slot} onChange={(value) => { setSlot(value); setChoices({}); setRouteId(null); }} options={[{ value: 'MORNING', label: w('desk.man.morning') }, { value: 'EVENING', label: w('desk.man.evening') }]} />
        </div>
        {canWrite ? (
          <button type="button" className={buttons.primary} disabled={busy || pending.length === 0} onClick={() => void save()}>
            {w('desk.res.save')}
            {pending.length > 0 ? ` · ${pending.length}` : ''}
          </button>
        ) : null}
      </PageHeader>
      <DeliveriesTabs active="/deliveries/results" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label={w('desk.res.stops')} value={number(all.length)} />
        <StatCard label={w('desk.res.delivered')} value={number(count((stop) => stop.status === 'DELIVERED'))} />
        <StatCard label={w('desk.res.failed')} value={number(count((stop) => stop.status === 'FAILED'))} tone={count((stop) => stop.status === 'FAILED') > 0 ? 'red' : undefined} />
        <StatCard label={w('desk.res.notMarked')} value={number(count(isOpen))} />
      </div>
      {data && routes.length === 0 ? <Notice tone="neutral">{w('desk.res.empty')}</Notice> : null}
      {route ? (
        <section className={panel}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            {routes.length > 1 ? (
              <div className="w-72">
                <select className={control} aria-label={w('desk.disp.tab.riders')} value={route.id} onChange={(event) => setRouteId(event.target.value)}>
                  {routes.map((row) => (
                    <option key={row.id} value={row.id}>{w('desk.res.route', { zones: row.zones.join(', '), rider: row.rider })}</option>
                  ))}
                </select>
              </div>
            ) : (
              <h2 className="text-base font-semibold text-[#0E2218]">{w('desk.res.route', { zones: route.zones.join(', '), rider: route.rider })}</h2>
            )}
            <div className="w-[448px] max-w-full">
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'ALL', label: w('desk.res.all') },
                  { value: 'DELIVERED', label: w('desk.res.delivered') },
                  { value: 'FAILED', label: w('desk.res.failed') },
                  { value: 'OPEN', label: w('desk.res.notMarked') },
                ]}
              />
            </div>
          </div>
          <DataTable
            rows={shown}
            rowKey={(stop) => stop.id}
            empty={w('desk.res.noStops')}
            columns={[
              { key: 'no', label: w('desk.res.col.no'), cell: (stop) => stop.position },
              { key: 'customer', label: w('desk.res.col.customer'), cell: (stop) => stop.customer },
              { key: 'address', label: w('desk.res.col.address'), cell: (stop) => stop.address },
              { key: 'qty', label: w('desk.res.col.qty'), cell: qtyText },
              {
                key: 'result',
                label: w('desk.res.col.result'),
                cell: (stop) => {
                  if (!isOpen(stop)) {
                    return <Badge tone={resultTone[stop.status] ?? 'neutral'}>{w(stop.status === 'DELIVERED' ? 'desk.res.delivered' : 'desk.res.failed')}</Badge>;
                  }
                  if (!canWrite) {
                    return <Badge>{w('desk.res.notMarked')}</Badge>;
                  }
                  const choice = choices[stop.id];
                  return (
                    <div className="w-40">
                      <select
                        className={control}
                        aria-label={`${w('desk.res.col.result')} · ${stop.customer}`}
                        value={choice?.status ?? ''}
                        onChange={(event) => change(stop, event.target.value ? { status: event.target.value as Choice['status'], reason: choice?.reason ?? '' } : null)}
                      >
                        <option value="">{w('desk.res.choose')}</option>
                        <option value="DELIVERED">{w('desk.res.delivered')}</option>
                        <option value="FAILED">{w('desk.res.failed')}</option>
                      </select>
                    </div>
                  );
                },
              },
              {
                key: 'reason',
                label: w('desk.res.col.reason'),
                cell: (stop) => {
                  const choice = choices[stop.id];
                  if (choice?.status === 'FAILED') {
                    return (
                      <input
                        className={control}
                        aria-label={`${w('desk.res.col.reason')} · ${stop.customer}`}
                        placeholder={w('desk.res.reasonPlaceholder')}
                        maxLength={200}
                        value={choice.reason}
                        aria-invalid={!choice.reason.trim()}
                        onChange={(event) => change(stop, { ...choice, reason: event.target.value })}
                      />
                    );
                  }
                  return stop.reason ?? '—';
                },
              },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}
