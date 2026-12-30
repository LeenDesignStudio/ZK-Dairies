'use client';

import { Map as MapIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { DataTable, Notice, TextField, Toggle, buttons } from '@/components/kit';
import { Panel, panel } from '@/components/screen';
import { StreetMap } from '@/components/street-map';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';
import { LAHORE, cornersOf, holesOf, type SlotSettings, type Zone } from '@/lib/zones';

export default function ZonesPage() {
  const { w, number } = useWords();
  const router = useRouter();
  const canWrite = useCan('deliveries.write');
  const { data, error, reload } = useLoad<Zone[]>('/ops/zones');
  const saved = useLoad<SlotSettings>('/ops/slots');
  const { busy, error: failed, act } = useAct();
  const [slots, setSlots] = useState<SlotSettings | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => setSlots(saved.data), [saved.data]);

  const zones = data ?? [];
  const current = zones.find((zone) => zone.id === picked) ?? zones.find((zone) => zone.active) ?? zones[0];
  const shapes = useMemo(
    () => (data ?? []).map((zone) => ({ id: zone.id, name: zone.name, points: cornersOf(zone.polygon), holes: holesOf(zone.polygon), tone: zone.active ? ('zone' as const) : ('late' as const) })),
    [data],
  );
  const toggle = async (zone: Zone, active: boolean) => {
    if (await act('PATCH', `/ops/zones/${zone.id}`, { active })) {
      await reload();
    }
  };
  const save = async () => {
    if (slots && (await act('PUT', '/ops/slots', slots))) {
      setNote(w('ops.saved'));
      await saved.reload();
    }
  };
  const changed = JSON.stringify(slots) !== JSON.stringify(saved.data);
  const slotLabel = (zone: Zone) => (zone.slots.length > 1 ? w('ops.zone.slot.both') : zone.slots[0] ? w(`ops.zone.slot.${zone.slots[0]}`) : '—');

  return (
    <div className="space-y-4">
      {canWrite ? <button type="button" className={`${buttons.primary} absolute end-8 top-8`} disabled={busy || !slots || !changed} onClick={() => void save()}>{w('ops.zone.saveChanges')}</button> : null}
      {error || saved.error || failed ? <Notice tone="danger">{error || saved.error || failed}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={panel}>
          <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{w('ops.zone.zones')}</h2>
          <StreetMap className="h-[400px]" center={LAHORE} zones={shapes} selectedZoneId={picked} onSelectZone={setPicked}>
            {canWrite ? (
              <div className="absolute start-4 top-4 z-10 flex gap-2">
                <Link href="/zones/new" className="flex h-9 items-center gap-2 rounded-lg bg-[#0E2218] px-3.5 text-[13px] font-bold text-white">
                  <MapIcon className="size-4" aria-hidden="true" />
                  {w('ops.zone.draw')}
                </Link>
                {current ? <Link href={`/zones/${current.id}`} className="flex h-9 items-center rounded-lg border border-[#CCD6D0] bg-white px-3.5 text-[13px] font-bold text-[#0E2218]">{w('ops.zone.edit')}</Link> : null}
              </div>
            ) : null}
          </StreetMap>
        </section>
        <Panel title={w('ops.zone.slots')}>
          {slots ? (
            <fieldset disabled={!canWrite} className="space-y-4">
              {(['morning', 'evening'] as const).map((slot) => (
                <div key={slot}>
                  <p className="mb-2 text-sm font-semibold text-[#0E2218]">{w(slot === 'morning' ? 'ops.zone.slot.MORNING' : 'ops.zone.slot.EVENING')}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <TextField label={w('ops.zone.from')} type="time" value={slots[slot].from} onChange={(event) => setSlots({ ...slots, [slot]: { ...slots[slot], from: event.target.value } })} />
                    <TextField label={w('ops.zone.to')} type="time" value={slots[slot].to} onChange={(event) => setSlots({ ...slots, [slot]: { ...slots[slot], to: event.target.value } })} />
                  </div>
                </div>
              ))}
              {(['sundays', 'holidays'] as const).map((key) => (
                <div key={key} className="flex items-center justify-between border-t border-[#E2E9E5] pt-3.5">
                  <span className="text-sm text-[#0E2218]">{w(`ops.zone.${key}`)}</span>
                  <Toggle label={w(`ops.zone.${key}`)} checked={slots[key]} disabled={!canWrite} onChange={(value) => setSlots({ ...slots, [key]: value })} />
                </div>
              ))}
            </fieldset>
          ) : null}
        </Panel>
      </div>
      <Panel title={w('ops.zone.list')}>
        <DataTable
          rows={zones}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          selectedKey={current?.id}
          onSelect={(row) => (row.id === current?.id && canWrite ? router.push(`/zones/${row.id}`) : setPicked(row.id))}
          columns={[
            { key: 'zone', label: w('ops.zone.zone'), cell: (row) => <span className="font-semibold">{row.name}</span> },
            { key: 'slots', label: w('ops.zone.slots'), cell: slotLabel },
            { key: 'riders', label: w('ops.zone.riders'), cell: (row) => number(row.riders) },
            { key: 'customers', label: w('ops.zone.customers'), cell: (row) => (row.customers === 0 && row.leads > 0 ? w('ops.zone.leads', { count: row.leads }) : number(row.customers)) },
            { key: 'active', label: w('ops.active'), end: true, cell: (row) => <span className="inline-flex" onClick={(event) => event.stopPropagation()}><Toggle label={`${row.name} · ${w('ops.active')}`} checked={row.active} disabled={!canWrite || busy} onChange={(active) => void toggle(row, active)} /></span> },
          ]}
        />
      </Panel>
    </div>
  );
}
