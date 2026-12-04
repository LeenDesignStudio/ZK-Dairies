'use client';

import { t } from '@zk/i18n';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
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
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/audit');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(body));
        return;
      }
      setRows(body as AuditRow[]);
    })();
  }, [call]);

  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t('en', 'admin.audit.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {rows.length === 0 ? <p className="text-muted-foreground">{t('en', 'admin.audit.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-3">{t('en', 'admin.audit.when')}</th>
              <th className="py-2 pr-3">{t('en', 'admin.audit.actor')}</th>
              <th className="py-2 pr-3">{t('en', 'admin.audit.action')}</th>
              <th className="py-2">{t('en', 'admin.audit.entity')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pr-3">{row.createdAt}</td>
                <td className="py-2 pr-3">{row.actorName ?? ''}</td>
                <td className="py-2 pr-3">{row.action}</td>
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
