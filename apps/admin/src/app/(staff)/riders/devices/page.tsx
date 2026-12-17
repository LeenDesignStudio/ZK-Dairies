'use client';

import Link from 'next/link';
import { Person } from '@/components/dialog';
import { FleetHeader } from '@/components/fleet-header';
import { Badge, DataTable, Notice, buttons, type BadgeTone } from '@/components/kit';
import { Panel } from '@/components/screen';
import { initialsOf, useAct, useCan, useLoad, useWords, type Words } from '@/lib/page';

type Device = {
  id: string;
  rider: string;
  model: string | null;
  platform: string | null;
  requestedAt: string;
  place: string | null;
  approvedBy: { name: string; role: string } | null;
  lastSeenAt: string | null;
  state: 'WAITING' | 'ACTIVE' | 'REVOKED' | 'REJECTED';
};

const TONES: Record<Device['state'], BadgeTone> = { WAITING: 'warning', ACTIVE: 'success', REVOKED: 'danger', REJECTED: 'danger' };

function ago(iso: string, { w }: Words): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) {
    return w('ops.fleet.now');
  }
  if (minutes < 60) {
    return w('ops.fleet.minutesAgo', { count: minutes });
  }
  return minutes < 1440 ? w('ops.fleet.hoursAgo', { count: Math.floor(minutes / 60) }) : w('ops.fleet.daysAgo', { count: Math.floor(minutes / 1440) });
}

export default function DevicesPage() {
  const words = useWords();
  const { w, when } = words;
  const canWrite = useCan('deliveries.write');
  const { data, error, reload } = useLoad<{ waiting: Device[]; approved: Device[] }>('/ops/devices');
  const { busy, error: failed, act } = useAct();
  const decide = async (id: string, decision: 'approve' | 'reject' | 'revoke') => {
    if (await act('POST', `/ops/devices/${id}`, { decision })) {
      await reload();
    }
  };
  const phone = (row: Device) => [row.model ?? w('ops.fleet.unknown'), row.platform].filter(Boolean).join(' · ');
  const rider = { key: 'rider', label: w('ops.fleet.rider'), cell: (row: Device) => <Person name={row.rider} initials={initialsOf(row.rider)} /> };

  return (
    <div className="space-y-5">
      <FleetHeader active="/riders/devices">
        <Link href="/riders" className={buttons.primary}>{w('ops.fleet.add')}</Link>
      </FleetHeader>
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      <Panel title={w('ops.fleet.waiting')}>
        <DataTable
          rows={data?.waiting ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.fleet.noneWaiting')}
          columns={[
            rider,
            { key: 'device', label: w('ops.fleet.device'), cell: phone },
            { key: 'requested', label: w('ops.fleet.requested'), cell: (row) => when(row.requestedAt) },
            { key: 'place', label: w('ops.fleet.location'), cell: (row) => row.place ?? w('ops.fleet.unknown') },
            {
              key: 'action',
              label: '',
              end: true,
              cell: (row) =>
                canWrite ? (
                  <span className="flex justify-end gap-2">
                    <button type="button" className={buttons.primary} disabled={busy} onClick={() => void decide(row.id, 'approve')}>{w('ops.approve')}</button>
                    <button type="button" className={buttons.dangerOutline} disabled={busy} onClick={() => void decide(row.id, 'reject')}>{w('ops.reject')}</button>
                  </span>
                ) : null,
            },
          ]}
        />
      </Panel>
      <Panel title={w('ops.fleet.approved')}>
        <DataTable
          rows={data?.approved ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          columns={[
            rider,
            { key: 'device', label: w('ops.fleet.device'), cell: phone },
            { key: 'by', label: w('ops.fleet.approvedBy'), cell: (row) => (row.approvedBy ? `${row.approvedBy.name} (${row.approvedBy.role})` : '—') },
            { key: 'seen', label: w('ops.fleet.lastSeen'), cell: (row) => (row.lastSeenAt ? ago(row.lastSeenAt, words) : '—') },
            { key: 'state', label: w('ops.status'), cell: (row) => <Badge tone={TONES[row.state]}>{w(`ops.fleet.state.${row.state}`)}</Badge> },
            { key: 'action', label: '', end: true, cell: (row) => (canWrite && row.state === 'ACTIVE' ? <button type="button" className={buttons.dangerLink} disabled={busy} onClick={() => void decide(row.id, 'revoke')}>{w('ops.fleet.revoke')}</button> : null) },
          ]}
        />
      </Panel>
    </div>
  );
}
