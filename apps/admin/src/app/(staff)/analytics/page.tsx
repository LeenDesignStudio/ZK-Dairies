'use client';

import { useState } from 'react';
import { DataTable, Notice, Segmented, TextField, buttons } from '@/components/kit';
import { PageHeader, Panel, StatCard } from '@/components/screen';
import { WeeklyChart, type Week } from '@/components/weekly-chart';
import { csvOf, isoDaysAgo, saveFile, useLoad, useWords } from '@/lib/page';

type Rider = { id: string; name: string; zone: string | null; onTime: number | null; stopSeconds: number | null; rating: number | null; failed: number | null };
type Analytics = {
  from: string;
  to: string;
  subscribers: { count: number; change: number | null };
  churn: { percent: number | null; change: number | null };
  pouchesPerDay: number;
  onTime: number | null;
  walletShare: number | null;
  weeks: Week[];
  demand: { zone: string; morning: number; evening: number }[];
  riders: Rider[];
};
type Range = '30' | '90' | 'custom';

const percent = (value: number | null) => (value === null ? '—' : `${value}%`);
const change = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;

export default function AnalyticsPage() {
  const { w, number } = useWords();
  const [range, setRange] = useState<Range>('30');
  const [from, setFrom] = useState(isoDaysAgo(59));
  const [to, setTo] = useState(isoDaysAgo(0));
  const period = range === 'custom' ? { from, to } : { from: isoDaysAgo(Number(range) - 1), to: isoDaysAgo(0) };
  const valid = period.from !== '' && period.to !== '' && period.from <= period.to;
  const { data, error } = useLoad<Analytics>(valid ? `/ops/analytics?from=${period.from}&to=${period.to}` : null);
  const stop = (seconds: number | null) => (seconds === null ? '—' : w('ops.stat.minSec', { min: Math.floor(seconds / 60), sec: Math.round(seconds % 60) }));

  const exportAll = () => {
    if (!data) {
      return;
    }
    saveFile(
      `analytics-${data.from}-${data.to}.csv`,
      csvOf([
        [w('ops.stat.subscribers'), data.subscribers.count],
        [w('ops.stat.churn'), percent(data.churn.percent)],
        [w('ops.stat.pouches'), data.pouchesPerDay],
        [w('ops.stat.onTime'), percent(data.onTime)],
        [w('ops.stat.share'), percent(data.walletShare)],
        [],
        [w('ops.stat.weekly'), w('ops.stat.new'), w('ops.stat.paused')],
        ...data.weeks.map((week) => [week.from, week.added, week.paused]),
        [],
        [w('ops.zone.zone'), w('ops.zone.slot.MORNING'), w('ops.zone.slot.EVENING')],
        ...data.demand.map((row) => [row.zone, row.morning, row.evening]),
        [],
        [w('ops.fleet.rider'), w('ops.zone.zone'), w('ops.stat.onTimeShort'), w('ops.stat.avgStop'), w('ops.stat.rating'), w('ops.stat.failed')],
        ...data.riders.map((row) => [row.name, row.zone ?? '', percent(row.onTime), stop(row.stopSeconds), row.rating ?? '', percent(row.failed)]),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader title={w('ops.stat.title')} lead={w('ops.stat.lead')}>
        <Segmented<Range> options={[{ value: '30', label: w('ops.stat.30') }, { value: '90', label: w('ops.stat.90') }, { value: 'custom', label: w('ops.stat.custom') }]} value={range} onChange={setRange} />
        <button type="button" className={buttons.primary} disabled={!data} onClick={exportAll}>{w('ops.export')}</button>
      </PageHeader>
      {range === 'custom' ? (
        <div className="flex gap-3">
          <TextField label={w('ops.zone.from')} type="date" max={to} value={from} onChange={(event) => setFrom(event.target.value)} />
          <TextField label={w('ops.zone.to')} type="date" min={from} max={isoDaysAgo(0)} value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {data ? (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={w('ops.stat.subscribers')} value={number(data.subscribers.count)} detail={data.subscribers.change === null ? undefined : w('ops.stat.vs', { change: change(data.subscribers.change) })} />
            <StatCard label={w('ops.stat.churn')} value={percent(data.churn.percent)} detail={data.churn.change === null ? undefined : w('ops.stat.pts', { change: change(data.churn.change) })} />
            <StatCard label={w('ops.stat.pouches')} value={number(data.pouchesPerDay)} />
            <StatCard label={w('ops.stat.onTime')} value={percent(data.onTime)} />
            <StatCard label={w('ops.stat.share')} value={percent(data.walletShare)} detail={w('ops.stat.ofPayments')} />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
            <Panel title={w('ops.stat.weekly')}>
              <WeeklyChart weeks={data.weeks} />
            </Panel>
            <Panel title={w('ops.stat.demand')}>
              <DataTable
                rows={data.demand}
                rowKey={(row) => row.zone}
                empty={w('ops.none')}
                columns={[
                  { key: 'zone', label: w('ops.zone.zone'), cell: (row) => <span className="font-semibold">{row.zone}</span> },
                  { key: 'morning', label: w('ops.zone.slot.MORNING'), end: true, cell: (row) => (row.morning ? number(row.morning) : '—') },
                  { key: 'evening', label: w('ops.zone.slot.EVENING'), end: true, cell: (row) => (row.evening ? number(row.evening) : '—') },
                ]}
              />
            </Panel>
          </div>
          <Panel title={w('ops.stat.riders')}>
            <DataTable
              rows={data.riders}
              rowKey={(row) => row.id}
              empty={w('ops.none')}
              columns={[
                { key: 'rider', label: w('ops.fleet.rider'), cell: (row) => <span className="font-semibold">{row.name}</span> },
                { key: 'zone', label: w('ops.zone.zone'), cell: (row) => row.zone ?? '—' },
                { key: 'onTime', label: w('ops.stat.onTimeShort'), end: true, cell: (row) => percent(row.onTime) },
                { key: 'stop', label: w('ops.stat.avgStop'), end: true, cell: (row) => stop(row.stopSeconds) },
                { key: 'rating', label: w('ops.stat.rating'), end: true, cell: (row) => (row.rating === null ? '—' : row.rating.toFixed(1)) },
                { key: 'failed', label: w('ops.stat.failed'), end: true, cell: (row) => percent(row.failed) },
              ]}
            />
          </Panel>
        </>
      ) : null}
    </div>
  );
}
