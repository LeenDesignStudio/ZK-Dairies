'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type Segment = { id: string; name: string; customers: number; rule: unknown };

export default function SegmentsPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('support.write') ?? false;
  const [segments, setSegments] = useState<Segment[]>([]);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [language, setLanguage] = useState('');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const response = await call('/ops/segments');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setSegments(body as Segment[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(): Promise<void> {
    const response = await call('/ops/segments', {
      method: 'POST',
      body: JSON.stringify({
        name,
        ...(status === 'ACTIVE' || status === 'PAUSED' || status === 'INACTIVE' ? { status } : {}),
        ...(language === 'EN' || language === 'UR' ? { language } : {}),
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    await load();
  }

  return (
    <Stack>
      <PageHeader title={t('admin.nav.segments')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {segments.map((segment) => (
        <Panel key={segment.id} title={segment.name}>
          <p className="text-sm">{segment.customers}</p>
        </Panel>
      ))}
      {segments.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
      {canWrite ? (
        <div className="grid max-w-md gap-2">
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.segment')} />
          <select className={box} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t('admin.ops.segment')}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PAUSED">PAUSED</option>
            <option value="INACTIVE">INACTIVE</option>
          </select>
          <select className={box} value={language} onChange={(event) => setLanguage(event.target.value)}>
            <option value="">{t('admin.language')}</option>
            <option value="EN">EN</option>
            <option value="UR">UR</option>
          </select>
          <Button disabled={name.trim().length === 0 || (status.length === 0 && language.length === 0)} onClick={() => void save()}>{t('admin.ops.save')}</Button>
        </div>
      ) : null}
    </Stack>
  );
}
