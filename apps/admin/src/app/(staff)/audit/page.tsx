'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type AuditRow = {
  id: string;
  actorName: string | null;
  action: string;
  entity: string;
  entityId: string;
  createdAt: string;
};

export default function AuditPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/audit');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(locale, body));
        return;
      }
      setRows(body as AuditRow[]);
    })();
  }, [call]);

  return (
    <Stack>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0E2218]">{t('admin.audit.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {rows.length === 0 ? <p className="text-muted-foreground">{t('admin.audit.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.audit.when')}</th>
              <th className="py-2 pe-3">{t('admin.audit.actor')}</th>
              <th className="py-2 pe-3">{t('admin.audit.action')}</th>
              <th className="py-2">{t('admin.audit.entity')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.createdAt}</td>
                <td className="py-2 pe-3">{row.actorName ?? ''}</td>
                <td className="py-2 pe-3">{row.action}</td>
                <td className="py-2">
                  {row.entity} {row.entityId}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}
