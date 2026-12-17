'use client';

import type { MessageKey } from '@zk/i18n';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Notice, buttons } from '@/components/kit';
import { Panel } from '@/components/screen';
import { reasonText } from '@/lib/flags';
import { saveFile, useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';

type Request = { id: string; kind: 'DELETION' | 'EXPORT'; status: 'PENDING' | 'DONE' | 'REJECTED'; customer: string; at: string };
type Flag = { id: string; customer: string; kind: string; reason: string; amount: number; at: string };
type Session = { id: string; kind: 'staff' | 'customer' | 'rider' | 'device'; who: string; role: string | null; device: string | null; at: string };

export default function SecurityPage() {
  const words = useWords();
  const { w, money, when } = words;
  const { call } = useSession();
  const canWrite = useCan('users.write');
  const requests = useLoad<Request[]>('/privacy/requests');
  const flags = useLoad<Flag[]>('/privacy/flags');
  const sessions = useLoad<Session[]>('/privacy/sessions');
  const { busy, error, act } = useAct();
  const [erasing, setErasing] = useState<Request | null>(null);

  const decide = async (row: Request, decision: 'approve' | 'reject') => {
    if (await act('POST', `/privacy/requests/${row.id}`, { decision })) {
      await requests.reload();
    }
    setErasing(null);
  };
  const download = async (row: Request) => {
    const response = await call(`/privacy/requests/${row.id}/export`);
    if (response.ok) {
      saveFile(`customer-${row.id}.json`, JSON.stringify(await response.json(), null, 2), 'application/json');
    }
  };
  const revoke = async (row: Session) => {
    if (await act('POST', `/privacy/sessions/${row.id}/revoke`, { kind: row.kind })) {
      await sessions.reload();
    }
  };
  const staff = (sessions.data ?? []).filter((row) => row.kind === 'staff');
  const others = (sessions.data ?? []).filter((row) => row.kind !== 'staff');
  const since = { key: 'since', label: w('ops.sec.since'), cell: (row: Session) => <span className="whitespace-nowrap">{when(row.at)}</span> };
  const end = { key: 'action', label: '', end: true, cell: (row: Session) => (canWrite ? <button type="button" className={buttons.dangerLink} disabled={busy} onClick={() => void revoke(row)}>{w('ops.sec.revoke')}</button> : null) };

  return (
    <div className="space-y-4">
      {requests.error || flags.error || sessions.error || error ? <Notice tone="danger">{requests.error || flags.error || sessions.error || error}</Notice> : null}
      <Panel title={w('ops.sec.requests')}>
        <DataTable
          rows={requests.data ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          columns={[
            { key: 'customer', label: w('ops.customer'), cell: (row) => <span className="font-semibold">{row.customer}</span> },
            { key: 'request', label: w('ops.sec.request'), cell: (row) => w(`ops.sec.${row.kind}`) },
            { key: 'asked', label: w('ops.sec.asked'), cell: (row) => when(row.at) },
            { key: 'status', label: w('ops.status'), cell: (row) => <Badge tone={row.status === 'PENDING' ? 'warning' : row.status === 'DONE' ? 'success' : 'neutral'}>{w(row.status === 'DONE' && row.kind === 'DELETION' ? 'ops.sec.DELETED' : `ops.sec.${row.status}`)}</Badge> },
            {
              key: 'action',
              label: '',
              end: true,
              cell: (row) =>
                !canWrite ? null : row.status === 'PENDING' ? (
                  <span className="flex justify-end gap-4">
                    <button type="button" className={buttons.link} disabled={busy} onClick={() => (row.kind === 'DELETION' ? setErasing(row) : void decide(row, 'approve'))}>{w('ops.approve')}</button>
                    <button type="button" className={buttons.dangerLink} disabled={busy} onClick={() => void decide(row, 'reject')}>{w('ops.reject')}</button>
                  </span>
                ) : row.status === 'DONE' && row.kind === 'EXPORT' ? (
                  <button type="button" className={buttons.link} onClick={() => void download(row)}>{w('ops.sec.download')}</button>
                ) : null,
            },
          ]}
        />
      </Panel>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title={w('ops.sec.flags')}>
          <DataTable
            rows={flags.data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            columns={[
              { key: 'customer', label: w('ops.customer'), cell: (row) => <span className="font-semibold">{row.customer}</span> },
              { key: 'flag', label: w('ops.sec.flag'), cell: (row) => reasonText(row.reason, words) },
              { key: 'amount', label: w('ops.amount'), end: true, cell: (row) => (row.amount > 0 ? money(row.amount) : '—') },
            ]}
          />
        </Panel>
        <Panel title={w('ops.sec.sessions')}>
          <DataTable
            rows={staff}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            columns={[
              { key: 'user', label: w('ops.sec.user'), cell: (row) => <span className="font-semibold">{row.role ? `${row.who} (${row.role})` : row.who}</span> },
              { key: 'device', label: w('ops.sec.device'), cell: (row) => row.device ?? '—' },
              since,
              end,
            ]}
          />
        </Panel>
      </div>
      {others.length > 0 ? (
        <Panel title={w('ops.sec.others')}>
          <DataTable
            rows={others}
            rowKey={(row) => `${row.kind}-${row.id}`}
            empty={w('ops.none')}
            columns={[
              { key: 'user', label: w('ops.sec.user'), cell: (row) => <span className="font-semibold">{row.who}</span> },
              { key: 'kind', label: w('ops.prod.type'), cell: (row) => w(`ops.sec.kind.${row.kind}` as MessageKey) },
              { key: 'device', label: w('ops.sec.device'), cell: (row) => row.device ?? '—' },
              since,
              end,
            ]}
          />
        </Panel>
      ) : null}
      {erasing ? (
        <Dialog
          title={w('ops.sec.DELETION')}
          onClose={() => setErasing(null)}
          footer={
            <>
              <button type="button" className={buttons.secondary} onClick={() => setErasing(null)}>{w('ops.cancel')}</button>
              <button type="button" className={buttons.danger} disabled={busy} onClick={() => void decide(erasing, 'approve')}>{w('ops.sec.erase')}</button>
            </>
          }
        >
          <p className="text-sm">{w('ops.sec.deleteAsk', { name: erasing.customer })}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
