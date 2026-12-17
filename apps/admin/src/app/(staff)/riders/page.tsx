'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DispatchHeader } from '@/components/fleet-header';
import { Badge, DataTable, Labeled, Notice, Segmented, TextField, Toggle, buttons, type BadgeTone } from '@/components/kit';
import { Person } from '@/components/dialog';
import { Panel } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { initialsOf, useAct, useCan, useLoad, useWords } from '@/lib/page';

type Slot = 'MORNING' | 'EVENING';
type Rider = {
  id: string;
  name: string;
  phone: string;
  active: boolean;
  zones: string[];
  zoneIds: string[];
  slots: Slot[];
  ratePaisa: number;
  today: { stops: number; slot: Slot | 'BOTH' | null };
  state: 'ON_RUN' | 'OFF_DUTY' | 'INACTIVE';
};
type Zone = { id: string; name: string; active: boolean };

const TONES: Record<Rider['state'], BadgeTone> = { ON_RUN: 'success', OFF_DUTY: 'neutral', INACTIVE: 'danger' };

export default function RidersPage() {
  const { w } = useWords();
  const canWrite = useCan('deliveries.write');
  const { data, error, reload } = useLoad<Rider[]>('/ops/riders');
  const zones = useLoad<Zone[]>('/ops/zones');
  const [editing, setEditing] = useState<Rider | null>(null);
  const [round, setRound] = useState(0);
  const [note, setNote] = useState('');
  const start = (rider: Rider | null) => {
    setEditing(rider);
    setRound((value) => value + 1);
  };
  return (
    <div className="space-y-5">
      <DispatchHeader active="/riders">
        <Link href="/riders/devices" className={buttons.secondary}>{w('ops.fleet.tab.devices')}</Link>
        {canWrite ? <button type="button" className={buttons.primary} onClick={() => start(null)}>{w('ops.fleet.add')}</button> : null}
      </DispatchHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className={`grid items-start gap-4 ${canWrite ? 'xl:grid-cols-[minmax(0,1fr)_360px]' : ''}`}>
        <Panel title={w('ops.fleet.title')}>
          <DataTable
            rows={data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            selectedKey={editing?.id}
            onSelect={canWrite ? start : undefined}
            columns={[
              { key: 'rider', label: w('ops.fleet.rider'), cell: (row) => <Person name={row.name} initials={initialsOf(row.name)} /> },
              { key: 'phone', label: w('ops.fleet.phone'), cell: (row) => <span dir="ltr" className="whitespace-nowrap">{row.phone}</span> },
              { key: 'zones', label: w('ops.fleet.zones'), cell: (row) => row.zones.join(', ') || '—' },
              { key: 'today', label: w('ops.fleet.today'), cell: (row) => (row.today.stops > 0 && row.today.slot ? w('ops.fleet.stops', { count: row.today.stops, slot: w(`ops.fleet.slot.${row.today.slot}`) }) : '—') },
              { key: 'status', label: w('ops.status'), cell: (row) => <Badge tone={TONES[row.state]}>{w(`ops.fleet.${row.state}`)}</Badge> },
            ]}
          />
        </Panel>
        {canWrite ? (
          <RiderForm
            key={round}
            rider={editing}
            zones={(zones.data ?? []).filter((zone) => zone.active || editing?.zoneIds.includes(zone.id))}
            onSaved={() => {
              start(null);
              setNote(w('ops.saved'));
              void reload();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

type SlotChoice = Slot | 'BOTH';

function RiderForm({ rider, zones, onSaved }: { rider: Rider | null; zones: Zone[]; onSaved: () => void }) {
  const { w } = useWords();
  const { busy, error, setError, act } = useAct();
  const [name, setName] = useState(rider?.name ?? '');
  const [phone, setPhone] = useState(rider?.phone ?? '');
  const [covered, setCovered] = useState<string[]>(rider?.zoneIds ?? []);
  const [slot, setSlot] = useState<SlotChoice>(rider ? (rider.slots.length > 1 ? 'BOTH' : (rider.slots[0] ?? 'MORNING')) : 'MORNING');
  const [rate, setRate] = useState(rider ? String(rider.ratePaisa / 100) : '');
  const [active, setActive] = useState(rider?.active ?? true);

  const save = async () => {
    const base = { name: name.trim(), phone: phone.trim(), zoneIds: covered, slots: slot === 'BOTH' ? ['MORNING', 'EVENING'] : [slot] };
    const ratePaisa = rupeesToPaisa(rate || '0');
    if (ratePaisa === null || ratePaisa < 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act(rider ? 'PATCH' : 'POST', rider ? `/ops/riders/${rider.id}` : '/ops/riders', rider ? { ...base, ratePaisa, active } : base)) {
      onSaved();
    }
  };

  return (
    <Panel title={w(rider ? 'ops.fleet.edit' : 'ops.fleet.add')}>
      <div className="space-y-4">
        <TextField label={w('ops.fleet.fullName')} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label={w('ops.fleet.mobile')} type="tel" dir="ltr" placeholder="+92 3xx xxxxxxx" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <div>
          <p className="mb-1.5 text-xs font-semibold text-[#0E2218]">{w('ops.fleet.zonesCovered')}</p>
          <div className="flex flex-wrap gap-2">
            {zones.map((zone) => {
              const on = covered.includes(zone.id);
              return (
                <button key={zone.id} type="button" aria-pressed={on} className={`rounded-full border px-3 py-1.5 text-sm ${on ? 'border-[#00803A] bg-[#EAF5EE] font-semibold text-[#00803A]' : 'border-[#CCD6D0] text-[#4A5A52]'}`} onClick={() => setCovered((ids) => (on ? ids.filter((id) => id !== zone.id) : [...ids, zone.id]))}>
                  {zone.name}
                </button>
              );
            })}
          </div>
        </div>
        <Labeled label={w('ops.fleet.slots')}>
          <Segmented<SlotChoice> options={[{ value: 'MORNING', label: w('ops.fleet.Morning') }, { value: 'EVENING', label: w('ops.fleet.Evening') }, { value: 'BOTH', label: w('ops.fleet.Both') }]} value={slot} onChange={setSlot} />
        </Labeled>
        {rider ? (
          <>
            <TextField label={w('ops.fleet.rate')} inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} />
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#0E2218]">{w('ops.active')}</span>
              <Toggle label={w('ops.active')} checked={active} onChange={setActive} />
            </div>
          </>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <button type="button" className={`${buttons.primary} w-full`} disabled={busy || !name.trim() || !phone.trim()} onClick={() => void save()}>{w('ops.fleet.saveRider')}</button>
      </div>
    </Panel>
  );
}
