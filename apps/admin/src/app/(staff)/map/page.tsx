'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Rider = { id: string; name: string; lat: string | null; lng: string | null; at: string | null; delivered: number; failed: number; open: number };

export default function LiveMapPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [riders, setRiders] = useState<Rider[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/ops/live');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setRiders(body as Rider[]);
    })();
  }, [call, locale]);

  return (
    <Stack>
      <PageHeader title={t('admin.ops.live')} lead={t('admin.ops.mapLead')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {riders.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {riders.map((rider) => (
          <Panel key={rider.id} title={rider.name}>
            <p className="text-sm">{t('admin.ops.delivered')} {rider.delivered} · {t('admin.ops.failed')} {rider.failed} · {t('admin.ops.open')} {rider.open}</p>
            {rider.lat && rider.lng ? (
              <a className="mt-2 inline-block text-sm text-[#2F6FED] underline-offset-4 hover:underline" href={`https://maps.google.com/?q=${rider.lat},${rider.lng}`} target="_blank" rel="noreferrer">
                {rider.lat}, {rider.lng}
              </a>
            ) : (
              <p className="mt-2 text-sm text-[#64748B]">{t('admin.ops.empty')}</p>
            )}
          </Panel>
        ))}
      </div>
    </Stack>
  );
}
