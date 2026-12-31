'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Facts, Notice, TextField, Toggle, buttons } from '@/components/kit';
import { PlaceSearch } from '@/components/place-search';
import { Panel } from '@/components/screen';
import { StreetMap, type MapPoint } from '@/components/street-map';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';
import { LAHORE, cornersOf, holesOf, spanText, type SlotName, type SlotSettings, type Zone } from '@/lib/zones';

type Rider = { id: string; name: string; active: boolean };
const textOf = (points: readonly MapPoint[]) => points.map((point) => `${point.lat},${point.lng}`).join(';');
const round = (value: number) => Number(value.toFixed(6));

export default function ZoneEditorPage() {
  const { id } = useParams<{ id: string }>();
  const zones = useLoad<Zone[]>('/ops/zones');
  const zone = zones.data?.find((row) => row.id === id) ?? null;
  if (zones.error) {
    return <Notice tone="danger">{zones.error}</Notice>;
  }
  return zones.data && (zone || id === 'new') ? <Editor zone={zone} others={zones.data.filter((row) => row.id !== id)} /> : null;
}

function Editor({ zone, others }: { zone: Zone | null; others: Zone[] }) {
  const { w, number } = useWords();
  const router = useRouter();
  const canWrite = useCan('deliveries.write');
  const riders = useLoad<Rider[]>('/ops/riders');
  const slots = useLoad<SlotSettings>('/ops/slots');
  const { busy, error, setError, act } = useAct();
  const [name, setName] = useState(zone?.name ?? '');
  const [active, setActive] = useState(zone?.active ?? true);
  const [open, setOpen] = useState<SlotName[]>(zone?.slots ?? ['MORNING', 'EVENING']);
  const [team, setTeam] = useState<string[]>(zone?.riderIds ?? []);
  const [minimum, setMinimum] = useState(zone ? String(zone.minBalance / 100) : '0');
  const [points, setPoints] = useState<MapPoint[]>(() => cornersOf(zone?.polygon));
  const [asking, setAsking] = useState(false);
  const [find, setFind] = useState('');
  const [focus, setFocus] = useState<(MapPoint & { zoom: number }) | null>(null);
  const corners = textOf(points);
  const [began] = useState(corners);
  const inside = useLoad<{ customers: number; leads: number }>(points.length >= 3 ? `/ops/zones/inside?corners=${encodeURIComponent(corners)}` : null);
  const shapes = useMemo(() => others.filter((row) => row.active).map((row) => ({ id: row.id, name: row.name, points: cornersOf(row.polygon), holes: holesOf(row.polygon) })), [others]);
  const draft = useMemo(() => ({ label: name.trim() ? w('ops.zone.drawing', { name: name.trim() }) : '', points }), [name, points, w]);

  const save = async () => {
    const minBalance = rupeesToPaisa(minimum || '0');
    if (points.length < 3) {
      setError(w('ops.zone.corners'));
      return;
    }
    if (minBalance === null || minBalance < 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act(zone ? 'PATCH' : 'POST', zone ? `/ops/zones/${zone.id}` : '/ops/zones', { name: name.trim(), slots: open, ...(zone && corners === began ? {} : { points }), minBalance, active, riderIds: team })) {
      router.push('/zones');
    }
  };
  const remove = async () => {
    if (zone && (await act('DELETE', `/ops/zones/${zone.id}`))) {
      router.push('/zones');
      return;
    }
    setAsking(false);
  };
  const flip = <T extends string>(list: T[], item: T) => (list.includes(item) ? list.filter((row) => row !== item) : [...list, item]);

  return (
    <div className="space-y-4">
      {canWrite ? <button type="button" className={`${buttons.primary} absolute end-8 top-8`} disabled={busy || !name.trim() || open.length === 0} onClick={() => void save()}>{w('ops.zone.save')}</button> : null}
      {error || inside.error ? <Notice tone="danger">{error || inside.error}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-3 max-w-md">
            <PlaceSearch label={w('admin.place.find')} hint={w('admin.place.findHint')} value={find} maxLength={120} onChange={setFind} onPlace={(place) => setFocus({ lat: place.lat, lng: place.lng, zoom: 15 })} />
          </div>
          <StreetMap
            className="h-[600px] border border-[#E2E9E5]"
            center={LAHORE}
            zones={shapes}
            draft={draft}
            fitToDraft={zone !== null}
            focus={focus}
            onPick={canWrite && points.length < 300 ? (point) => setPoints((rows) => [...rows, { lat: round(point.lat), lng: round(point.lng) }]) : undefined}
            onMoveCorner={canWrite ? (index, point) => setPoints((rows) => rows.map((row, at) => (at === index ? { lat: round(point.lat), lng: round(point.lng) } : row))) : undefined}
          />
          <div className="mt-2.5 flex items-center gap-4 text-sm text-[#4A5A52]">
            <span className="flex-1">{w('ops.zone.hint')}</span>
            {canWrite ? (
              <>
                <button type="button" className={buttons.link} disabled={points.length === 0} onClick={() => setPoints((rows) => rows.slice(0, -1))}>{w('ops.zone.undo')}</button>
                <button type="button" className={buttons.dangerLink} disabled={points.length === 0} onClick={() => setPoints([])}>{w('ops.zone.clear')}</button>
              </>
            ) : null}
          </div>
        </div>
        <Panel title={zone ? w('ops.zone.zone') : w('ops.zone.new')}>
          <fieldset disabled={!canWrite} className="space-y-4">
            <TextField label={w('ops.name')} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#0E2218]">{w('ops.active')}</span>
              <Toggle label={w('ops.active')} checked={active} onChange={setActive} />
            </div>
            <Checks title={w('ops.zone.slots')}>
              {(['MORNING', 'EVENING'] as const).map((slot) => (
                <Check key={slot} checked={open.includes(slot)} onChange={() => setOpen((list) => flip(list, slot))} label={w(slot === 'MORNING' ? 'ops.zone.morning' : 'ops.zone.evening', { hours: slots.data ? spanText(slot === 'MORNING' ? slots.data.morning : slots.data.evening) : '' })} />
              ))}
            </Checks>
            <Checks title={w('ops.zone.riders')}>
              {(riders.data ?? []).filter((rider) => rider.active || team.includes(rider.id)).map((rider) => (
                <Check key={rider.id} checked={team.includes(rider.id)} onChange={() => setTeam((list) => flip(list, rider.id))} label={rider.name} />
              ))}
              {riders.data?.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('ops.zone.noRiders')}</p> : null}
            </Checks>
            <TextField label={w('ops.zone.minimum')} inputMode="decimal" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
            <Facts
              rows={[
                { label: w('ops.zone.inside'), value: inside.data ? number(inside.data.customers) : '—' },
                { label: w('ops.zone.leadsInside'), value: inside.data ? number(inside.data.leads) : '—' },
              ]}
            />
            {zone && canWrite ? <button type="button" className={`${buttons.dangerOutline} w-full`} onClick={() => setAsking(true)}>{w('ops.zone.delete')}</button> : null}
          </fieldset>
        </Panel>
      </div>
      {asking && zone ? (
        <Dialog
          title={w('ops.zone.delete')}
          onClose={() => setAsking(false)}
          footer={
            <>
              <button type="button" className={buttons.secondary} onClick={() => setAsking(false)}>{w('ops.cancel')}</button>
              <button type="button" className={buttons.danger} disabled={busy} onClick={() => void remove()}>{w('ops.zone.delete')}</button>
            </>
          }
        >
          <p className="text-sm">{w('ops.zone.deleteAsk', { name: zone.name })}</p>
        </Dialog>
      ) : null}
    </div>
  );
}

function Checks({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-[#0E2218]">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" className="size-4 accent-[#00803A]" checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}
