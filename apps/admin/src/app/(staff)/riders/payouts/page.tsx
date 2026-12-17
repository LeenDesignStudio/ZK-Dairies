'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { FleetHeader } from '@/components/fleet-header';
import { Badge, DataTable, Notice, TextField, buttons, control } from '@/components/kit';
import { Panel, StatCard } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { csvOf, isoDaysAgo, saveFile, useAct, useCan, useLoad, useWords } from '@/lib/page';

type Row = { riderId: string; rider: string; zoneIds: string[]; deliveries: number; ratePaisa: number; bonus: number; deductions: number; total: number; status: 'DUE' | 'PAID' };
type Period = { from: string; to: string };

/** The half-months riders are paid for, newest first. */
function periods(today: string, count: number): Period[] {
  const list: Period[] = [];
  let month = today.slice(0, 7);
  let second = Number(today.slice(8)) > 15;
  while (list.length < count) {
    const [year = 0, number = 1] = month.split('-').map(Number);
    const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
    list.push(second ? { from: `${month}-16`, to: `${month}-${last}` } : { from: `${month}-01`, to: `${month}-15` });
    if (!second) {
      month = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
    }
    second = !second;
  }
  return list;
}

export default function PayoutsPage() {
  const { w, money, number, day } = useWords();
  const canWrite = useCan('billing.write');
  const choices = periods(isoDaysAgo(0), 6);
  const [from, setFrom] = useState(choices[0]?.from ?? '');
  const period = choices.find((item) => item.from === from) ?? (choices[0] as Period);
  const { data, error, reload } = useLoad<{ rows: Row[] }>(`/ops/payouts?from=${period.from}&to=${period.to}`);
  const zones = useLoad<{ id: string; name: string }[]>('/promos/zones');
  const { busy, error: failed, act } = useAct();
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const label = (item: Period) => `${day(item.from)} – ${day(item.to)}`;
  const rows = (data?.rows ?? []).filter((row) => (!zone || row.zoneIds.includes(zone)) && (!status || row.status === status));
  const chosen = rows.filter((row) => picked.includes(row.riderId) && row.status === 'DUE');
  const sum = (list: Row[]) => list.reduce((total, row) => total + row.total, 0);

  const exportRows = () =>
    saveFile(
      `payouts-${period.from}.csv`,
      csvOf([
        [w('ops.fleet.rider'), w('ops.pay.deliveries'), w('ops.pay.rate'), w('ops.pay.bonus'), w('ops.pay.deductions'), w('ops.pay.sum'), w('ops.status')],
        ...rows.map((row) => [row.rider, row.deliveries, row.ratePaisa / 100, row.bonus / 100, row.deductions / 100, row.total / 100, w(`ops.pay.${row.status}`)]),
      ]),
    );
  const markPaid = async () => {
    if (await act('POST', '/ops/payouts/paid', { riderIds: chosen.map((row) => row.riderId), ...period })) {
      setPicked([]);
      setNote(w('ops.pay.marked'));
      await reload();
    }
    setAsking(false);
  };

  return (
    <div className="space-y-5">
      <FleetHeader active="/riders/payouts">
        <button type="button" className={buttons.secondary} disabled={rows.length === 0} onClick={exportRows}>{w('ops.export')}</button>
        {canWrite ? <button type="button" className={buttons.primary} disabled={busy || chosen.length === 0} onClick={() => setAsking(true)}>{w('ops.pay.mark')}</button> : null}
      </FleetHeader>
      <div className="flex flex-wrap gap-3">
        <select className={`${control} max-w-52`} aria-label={w('ops.pay.period')} value={period.from} onChange={(event) => { setFrom(event.target.value); setPicked([]); }}>
          {choices.map((item) => <option key={item.from} value={item.from}>{label(item)} {item.to.slice(0, 4)}</option>)}
        </select>
        <select className={`${control} max-w-44`} aria-label={w('ops.fleet.zones')} value={zone} onChange={(event) => setZone(event.target.value)}>
          <option value="">{w('ops.pay.allZones')}</option>
          {(zones.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select className={`${control} max-w-44`} aria-label={w('ops.status')} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{w('ops.pay.allStatuses')}</option>
          <option value="DUE">{w('ops.pay.DUE')}</option>
          <option value="PAID">{w('ops.pay.PAID')}</option>
        </select>
      </div>
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={w('ops.pay.riders')} value={number(rows.length)} />
        <StatCard label={w('ops.pay.deliveries')} value={number(rows.reduce((total, row) => total + row.deliveries, 0))} />
        <StatCard label={w('ops.pay.total')} value={money(sum(rows))} />
        <StatCard label={w('ops.pay.paid')} value={money(sum(rows.filter((row) => row.status === 'PAID')))} />
      </div>
      <Panel title={w('ops.pay.table', { period: label(period) })}>
        <DataTable
          rows={rows}
          rowKey={(row) => row.riderId}
          empty={w('ops.none')}
          columns={[
            ...(canWrite
              ? [{
                  key: 'pick',
                  label: '',
                  cell: (row: Row) => (
                    <input
                      type="checkbox"
                      className="size-4 accent-[#00803A]"
                      aria-label={w('ops.pay.select', { name: row.rider })}
                      disabled={row.status === 'PAID'}
                      checked={row.status === 'DUE' && picked.includes(row.riderId)}
                      onChange={(event) => setPicked((ids) => (event.target.checked ? [...ids, row.riderId] : ids.filter((id) => id !== row.riderId)))}
                    />
                  ),
                }]
              : []),
            { key: 'rider', label: w('ops.fleet.rider'), cell: (row) => <span className="font-semibold">{row.rider}</span> },
            { key: 'deliveries', label: w('ops.pay.deliveries'), end: true, cell: (row) => number(row.deliveries) },
            { key: 'rate', label: w('ops.pay.rate'), end: true, cell: (row) => money(row.ratePaisa) },
            { key: 'bonus', label: w('ops.pay.bonus'), end: true, cell: (row) => money(row.bonus) },
            { key: 'deductions', label: w('ops.pay.deductions'), end: true, cell: (row) => money(row.deductions) },
            { key: 'total', label: w('ops.pay.sum'), end: true, cell: (row) => <span className="font-bold">{money(row.total)}</span> },
            { key: 'status', label: w('ops.status'), cell: (row) => <Badge tone={row.status === 'PAID' ? 'success' : 'warning'}>{w(`ops.pay.${row.status}`)}</Badge> },
            ...(canWrite ? [{ key: 'edit', label: '', end: true, cell: (row: Row) => (row.status === 'DUE' ? <button type="button" className={buttons.link} aria-label={w('ops.pay.change', { name: row.rider })} onClick={() => setEditing(row)}>{w('ops.camp.edit')}</button> : null) }] : []),
          ]}
        />
      </Panel>
      {editing ? (
        <Extras
          row={editing}
          period={period}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void reload();
          }}
        />
      ) : null}
      {asking ? (
        <Dialog
          title={w('ops.pay.mark')}
          onClose={() => setAsking(false)}
          footer={
            <>
              <button type="button" className={buttons.secondary} onClick={() => setAsking(false)}>{w('ops.cancel')}</button>
              <button type="button" className={buttons.primary} disabled={busy} onClick={() => void markPaid()}>{w('ops.pay.mark')}</button>
            </>
          }
        >
          <p className="text-sm">{w('ops.pay.confirm', { count: chosen.length, amount: money(sum(chosen)) })}</p>
        </Dialog>
      ) : null}
    </div>
  );
}

function Extras({ row, period, onClose, onDone }: { row: Row; period: Period; onClose: () => void; onDone: () => void }) {
  const { w } = useWords();
  const { busy, error, setError, act } = useAct();
  const [bonus, setBonus] = useState(String(row.bonus / 100));
  const [deductions, setDeductions] = useState(String(row.deductions / 100));
  const save = async () => {
    const extra = rupeesToPaisa(bonus || '0');
    const less = rupeesToPaisa(deductions || '0');
    if (extra === null || less === null || extra < 0 || less < 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act('POST', '/ops/payouts/extras', { riderId: row.riderId, ...period, bonus: extra, deductions: less })) {
      onDone();
    }
  };
  return (
    <Dialog
      title={row.rider}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy} onClick={() => void save()}>{w('ops.save')}</button>
        </>
      }
    >
      <TextField label={`${w('ops.pay.bonus')} (PKR)`} inputMode="decimal" value={bonus} onChange={(event) => setBonus(event.target.value)} />
      <TextField label={`${w('ops.pay.deductions')} (PKR)`} inputMode="decimal" value={deductions} onChange={(event) => setDeductions(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
