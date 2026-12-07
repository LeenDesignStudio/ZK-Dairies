'use client';

import type { MessageKey } from '@zk/i18n';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type PrivacyRequest = { id: string; kind: string; status: string; customer: string; at: string };
type SessionRow = { id: string; kind: string; who: string; at: string };

const KINDS: Record<string, MessageKey> = {
  EXPORT: 'admin.security.export',
  DELETION: 'admin.security.deletion',
  staff: 'admin.security.staff',
  customer: 'admin.security.customer',
  rider: 'admin.security.rider',
  device: 'admin.security.device',
};

function kindLabel(translate: (key: MessageKey) => string, kind: string): string {
  const key = KINDS[kind];
  return key ? translate(key) : kind;
}

export default function SecurityPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('users.write') ?? false;
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const [requestResponse, sessionResponse] = await Promise.all([call('/privacy/requests'), call('/privacy/sessions')]);
    const requestBody: unknown = await requestResponse.json().catch(() => null);
    const sessionBody: unknown = await sessionResponse.json().catch(() => null);
    if (!requestResponse.ok || !Array.isArray(requestBody)) {
      setError(messageFrom(locale, requestBody));
      return;
    }
    if (!sessionResponse.ok || !Array.isArray(sessionBody)) {
      setError(messageFrom(locale, sessionBody));
      return;
    }
    setError('');
    setRequests(requestBody as PrivacyRequest[]);
    setSessions(sessionBody as SessionRow[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: 'approve' | 'reject'): Promise<void> {
    const response = await call(`/privacy/requests/${id}`, { method: 'POST', body: JSON.stringify({ decision }) });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, payload));
      return;
    }
    const exported = payload && typeof payload === 'object' && 'export' in payload ? payload.export : undefined;
    if (exported) {
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `customer-${id}.json`;
      link.click();
      URL.revokeObjectURL(url);
    }
    await load();
  }

  async function revoke(row: SessionRow): Promise<void> {
    const response = await call(`/privacy/sessions/${row.id}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ kind: row.kind }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, payload));
      return;
    }
    await load();
  }

  return (
    <Stack>
      <PageHeader title={t('admin.nav.security')} lead={t('admin.security.lead')} />
      {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}
      <Panel title={t('admin.security.requests')}>
        {requests.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.security.empty')}</p> : null}
        <ul className="divide-y divide-[#E6E8EF]">
          {requests.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-[#0F1B2D]">{row.customer}</p>
                <p className="text-sm text-[#64748B]">
                  {kindLabel(t, row.kind)} · {row.status}
                </p>
              </div>
              {canWrite && row.status === 'PENDING' ? (
                <div className="flex gap-2">
                  <Button type="button" onClick={() => void decide(row.id, 'approve')}>
                    {t('admin.security.approve')}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => void decide(row.id, 'reject')}>
                    {t('admin.security.reject')}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={t('admin.security.sessions')}>
        {sessions.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.security.empty')}</p> : null}
        <ul className="divide-y divide-[#E6E8EF]">
          {sessions.map((row) => (
            <li key={`${row.kind}-${row.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-[#0F1B2D]">{row.who}</p>
                <p className="text-sm text-[#64748B]">{kindLabel(t, row.kind)}</p>
              </div>
              {canWrite ? (
                <Button type="button" variant="outline" onClick={() => void revoke(row)}>
                  {t('admin.security.revoke')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>
    </Stack>
  );
}
