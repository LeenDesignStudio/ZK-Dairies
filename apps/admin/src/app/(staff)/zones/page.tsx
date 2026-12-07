'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type Zone = { id: string; name: string; active: boolean; slots: string[]; minBalance: number };
type Point = { lat: number; lng: number };

export default function ZonesPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const [zones, setZones] = useState<Zone[]>([]);
  const [name, setName] = useState('');
  const [morning, setMorning] = useState(true);
  const [evening, setEvening] = useState(true);
  const [points, setPoints] = useState<Point[]>([]);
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

  async function save(): Promise<void> {
    const slots = [...(morning ? ['MORNING'] : []), ...(evening ? ['EVENING'] : [])];
    const response = await call('/ops/zones', { method: 'POST', body: JSON.stringify({ name, slots, points }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setPoints([]);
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

  return (
    <Stack>
      <PageHeader title={t('admin.nav.zones')} lead={t('admin.ops.zoneLead')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {zones.map((zone) => (
        <Panel key={zone.id} title={zone.name}>
          <p className="text-sm">{zone.slots.join(', ')} · {zone.active ? t('admin.ops.active') : ''}</p>
          {canWrite ? <Button className="mt-2" variant="outline" onClick={() => void toggle(zone)}>{t('admin.ops.active')}</Button> : null}
        </Panel>
      ))}
      {canWrite ? (
        <div className="grid max-w-xl gap-3">
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.zone')} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={morning} onChange={(event) => setMorning(event.target.checked)} />{t('admin.ops.morning')}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={evening} onChange={(event) => setEvening(event.target.checked)} />{t('admin.ops.evening')}</label>
          <button
            type="button"
            className="relative h-48 w-full rounded-2xl border border-[#E4E7EE] bg-white"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const x = (event.clientX - rect.left) / rect.width;
              const y = (event.clientY - rect.top) / rect.height;
              setPoints((current) => [...current, { lat: Number((31.7 - y * 0.4).toFixed(6)), lng: Number((74.2 + x * 0.4).toFixed(6)) }]);
            }}
          >
            {points.map((point, index) => (
              <span
                key={`${point.lat}-${point.lng}-${index}`}
                className="absolute size-3 rounded-full bg-[#2F6FED]"
                style={{ left: `${((point.lng - 74.2) / 0.4) * 100}%`, top: `${((31.7 - point.lat) / 0.4) * 100}%` }}
              />
            ))}
          </button>
          <p className="text-sm text-[#64748B]">{t('admin.ops.points')} {points.length}</p>
          <Button disabled={name.trim().length === 0 || points.length < 3 || (!morning && !evening)} onClick={() => void save()}>{t('admin.ops.save')}</Button>
        </div>
      ) : null}
    </Stack>
  );
}
