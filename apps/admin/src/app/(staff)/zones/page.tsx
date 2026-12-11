'use client';

import { Map as MapIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { panel } from '@/components/screen';
import { StreetMap } from '@/components/street-map';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

type Zone = { id: string; name: string; active: boolean; slots: string[]; minBalance: number; polygon: unknown; riders: number; customers: number };
type Point = { lat: number; lng: number };

const LAHORE = { lat: 31.5204, lng: 74.3587 };

function cornersFrom(polygon: unknown): Point[] {
  if (typeof polygon !== 'object' || polygon === null || !('coordinates' in polygon)) {
    return [];
  }
  const coordinates = polygon.coordinates;
  if (!Array.isArray(coordinates) || !Array.isArray(coordinates[0])) {
    return [];
  }
  const points: Point[] = [];
  for (const pair of coordinates[0]) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'number' || typeof pair[1] !== 'number') {
      continue;
    }
    points.push({ lng: pair[0], lat: pair[1] });
  }
  const first = points[0];
  const last = points[points.length - 1];
  if (first && last && points.length > 1 && first.lat === last.lat && first.lng === last.lng) {
    points.pop();
  }
  return points;
}

export default function ZonesPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const [zones, setZones] = useState<Zone[]>([]);
  const [name, setName] = useState('');
  const [morning, setMorning] = useState(true);
  const [evening, setEvening] = useState(true);
  const [points, setPoints] = useState<Point[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const response = await call('/ops/zones');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setZones(body as Zone[]);
  }

  useEffect(() => {
    void load();
  }, []);

  function beginEdit(zone: Zone): void {
    setEditing(zone.id);
    setName(zone.name);
    setPoints(cornersFrom(zone.polygon));
    setMorning(zone.slots.includes('MORNING'));
    setEvening(zone.slots.includes('EVENING'));
  }

  function clearCorners(): void {
    setEditing(null);
    setDrawing(false);
    setName('');
    setPoints([]);
  }

  async function save(): Promise<void> {
    const slots = [...(morning ? ['MORNING'] : []), ...(evening ? ['EVENING'] : [])];
    const path = editing ? `/ops/zones/${editing}` : '/ops/zones';
    const method = editing ? 'PATCH' : 'POST';
    const payload = editing ? { slots, points } : { name, slots, points };
    const response = await call(path, { method, body: JSON.stringify(payload) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    clearCorners();
    await load();
  }

  async function toggle(zone: Zone): Promise<void> {
    const response = await call(`/ops/zones/${zone.id}`, { method: 'PATCH', body: JSON.stringify({ active: !zone.active }) });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    await load();
  }

  const shapes = zones
    .filter((zone) => zone.id !== editing)
    .map((zone) => ({ id: zone.id, name: zone.name, points: cornersFrom(zone.polygon) }))
    .filter((zone) => zone.points.length >= 3);
  const placing = drawing || editing !== null;
  const canSave = (editing !== null || name.trim().length > 0) && points.length >= 3 && (morning || evening);

  return (
    <div className="space-y-4">
      {canWrite ? (
        <Button className="absolute end-8 top-8" disabled={!canSave} onClick={() => void save()}>{t('admin.ops.saveChanges')}</Button>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <section className="flex flex-col gap-3 rounded-[14px] border border-[#E2E9E5] bg-white p-[18px]">
          <h2 className="text-base font-bold text-[#0E2218]">{t('admin.ops.zones')}</h2>
          <StreetMap
            className="h-[440px] w-full"
            center={LAHORE}
            zones={shapes}
            draft={placing ? { label: name.trim() ? `${t('admin.ops.drawing')}: ${name.trim()}` : '', points } : null}
            onPick={placing ? (point) => setPoints((current) => [...current, { lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) }]) : undefined}
          >
            {canWrite ? (
              <div className="absolute start-4 top-4 z-10 flex gap-2">
                <button
                  type="button"
                  className="flex h-9 items-center gap-2 rounded-lg bg-[#0E2218] px-3.5 text-[13px] font-bold text-white disabled:opacity-50"
                  onClick={() => {
                    clearCorners();
                    setDrawing(true);
                  }}
                >
                  <MapIcon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  {t('admin.ops.drawZone')}
                </button>
                <button
                  type="button"
                  className="flex h-9 items-center rounded-lg border border-[#CCD6D0] bg-white px-3.5 text-[13px] font-bold text-[#0E2218] disabled:opacity-50"
                  disabled={selected === null}
                  onClick={() => {
                    const zone = zones.find((row) => row.id === selected);
                    if (zone) {
                      setDrawing(false);
                      beginEdit(zone);
                    }
                  }}
                >
                  {t('admin.ops.editShape')}
                </button>
              </div>
            ) : null}
          </StreetMap>
          <div className="flex items-center justify-between gap-3 text-sm text-[#4A5A52]">
            <span>{t('admin.ops.points')} {points.length}</span>
            {canWrite ? <Button type="button" variant="outline" disabled={!placing && points.length === 0} onClick={clearCorners}>{t('admin.ops.clearCorners')}</Button> : null}
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.ops.slots')}</h2>
          {drawing ? (
            <input className={`mt-3 ${box}`} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.zone')} />
          ) : null}
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={morning} disabled={!canWrite} onChange={(event) => setMorning(event.target.checked)} />
            {t('admin.ops.morning')}
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={evening} disabled={!canWrite} onChange={(event) => setEvening(event.target.checked)} />
            {t('admin.ops.evening')}
          </label>
        </section>
      </div>
      <section className={panel}>
        <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{t('admin.ops.zoneList')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52]">
                <th className="py-2 pe-3 font-medium">{t('admin.ops.zone')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.ops.slots')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.ops.riders')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.ops.customers')}</th>
                <th className="py-2 font-medium">{t('admin.ops.active')}</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((zone) => (
                <tr key={zone.id} className={`border-b border-[#E2E9E5] ${selected === zone.id ? 'bg-[#EAF5EE]' : ''}`}>
                  <td className="py-3 pe-3">
                    <button type="button" className="font-medium text-[#0E2218]" onClick={() => setSelected(zone.id)}>{zone.name}</button>
                  </td>
                  <td className="py-3 pe-3">{slotLabel(zone.slots, t)}</td>
                  <td className="py-3 pe-3">{zone.riders}</td>
                  <td className="py-3 pe-3">{zone.customers}</td>
                  <td className="py-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={zone.active}
                      aria-label={t('admin.ops.active')}
                      disabled={!canWrite}
                      className={`relative h-6 w-11 rounded-full ${zone.active ? 'bg-[#00803A]' : 'bg-[#E2E9E5]'}`}
                      onClick={() => void toggle(zone)}
                    >
                      <span className={`absolute top-0.5 size-5 rounded-full bg-white ${zone.active ? 'end-0.5' : 'start-0.5'}`} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function slotLabel(slots: string[], translate: (key: 'admin.ops.morning' | 'admin.ops.evening') => string): string {
  const names = [slots.includes('MORNING') ? translate('admin.ops.morning') : '', slots.includes('EVENING') ? translate('admin.ops.evening') : ''].filter(Boolean);
  return names.length > 0 ? names.join(', ') : '—';
}
