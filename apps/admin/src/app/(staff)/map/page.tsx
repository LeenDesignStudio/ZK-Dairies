'use client';

import { LIVE_REFRESH_MS } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { StreetMap } from '@/components/street-map';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Rider = { id: string; name: string; lat: string | null; lng: string | null; at: string | null; delivered: number; failed: number; open: number };

export default function LiveMapPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [riders, setRiders] = useState<Rider[]>([]);
  const [error, setError] = useState('');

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
    };
    void load();
    const timer = setInterval(() => void load(), LIVE_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [call, locale]);

  const markers = riders.flatMap((rider) => {
    const lat = rider.lat === null ? Number.NaN : Number(rider.lat);
    const lng = rider.lng === null ? Number.NaN : Number(rider.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return [];
    }
    return [{ id: rider.id, lat, lng, label: `${rider.name} ${rider.delivered}/${rider.open}` }];
  });

  return (
    <Stack>
      <PageHeader title={t('admin.ops.live')} lead={t('admin.ops.mapLead')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <StreetMap call={call} center={markers[0] ?? { lat: 31.5204, lng: 74.3587 }} markers={markers} />
      {riders.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.ops.empty')}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {riders.map((rider) => (
          <Panel key={rider.id} title={rider.name}>
            <p className="text-sm">{t('admin.ops.delivered')} {rider.delivered} · {t('admin.ops.failed')} {rider.failed} · {t('admin.ops.open')} {rider.open}</p>
          </Panel>
        ))}
      </div>
    </Stack>
  );
}
