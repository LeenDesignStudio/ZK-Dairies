'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

type Rider = { id: string; name: string; phone: string; active: boolean; zones: string[] };
type Detail = {
  id: string;
  name: string;
  phone: string;
  devices: { id: string; deviceId: string; approved: boolean }[];
  shifts: { id: string; startedAt: string; endedAt: string | null }[];
  routes: { id: string; slot: string; stops: number }[];
  payout: { expected: number; collected: number; handed: number; variance: number; closed: boolean } | null;
  reports: { id: string; kind: string; body: string; at: string }[];
  payoutRatePaisa?: number;
};
type Report = { id: string; rider: string; kind: string; body: string; at: string };

export default function RidersPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const canPay = session?.user.permissions.includes('billing.write') ?? false;
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statementId, setStatementId] = useState('');
  const [riders, setRiders] = useState<Rider[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const [riderRes, reportRes] = await Promise.all([call('/ops/riders'), call('/ops/reports')]);
    const riderBody: unknown = await riderRes.json().catch(() => null);
    const reportBody: unknown = await reportRes.json().catch(() => null);
    if (!riderRes.ok || !Array.isArray(riderBody)) {
      setError(messageFrom(locale, riderBody));
      return;
    }
    setError('');
    setRiders(riderBody as Rider[]);
    setReports(Array.isArray(reportBody) ? (reportBody as Report[]) : []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function open(id: string): Promise<void> {
    const response = await call(`/ops/riders/${id}`);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof body !== 'object' || body === null) {
      setError(messageFrom(locale, body));
      return;
    }
    setDetail(body as Detail);
  }

  async function addRider(): Promise<void> {
    const response = await call('/ops/riders', { method: 'POST', body: JSON.stringify({ name, phone }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setPhone('');
    await load();
  }

  async function approve(id: string): Promise<void> {
    const response = await call(`/riders/devices/${id}/approve`, { method: 'POST' });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    if (detail) {
      await open(detail.id);
    }
  }

  return (
    <Stack>
      <PageHeader title={t('admin.nav.riders')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {riders.map((rider) => (
          <Button key={rider.id} variant="outline" onClick={() => void open(rider.id)}>{rider.name} · {rider.zones.join(', ')}</Button>
        ))}
      </div>
      {canWrite ? (
        <div className="grid max-w-md gap-2">
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.name')} />
          <input className={box} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={t('admin.ops.phone')} />
          <Button disabled={name.trim().length === 0 || phone.trim().length < 8} onClick={() => void addRider()}>{t('admin.ops.onboard')}</Button>
        </div>
      ) : null}
      {detail ? (
        <>
          <Panel title={detail.name}>
            <p className="text-sm">{detail.phone}</p>
            {detail.devices.map((device) => (
              <div key={device.id} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span>{t('admin.ops.device')} {device.deviceId} · {device.approved ? t('admin.ops.active') : ''}</span>
                {canWrite && !device.approved ? <Button onClick={() => void approve(device.id)}>{t('admin.ops.approveDevice')}</Button> : null}
              </div>
            ))}
          </Panel>
          <Panel title={t('admin.ops.shift')}>
            {detail.shifts.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.ops.empty')}</p> : null}
            {detail.shifts.map((shift) => (
              <p key={shift.id} className="text-sm">{shift.startedAt.slice(0, 16).replace('T', ' ')} – {shift.endedAt ? shift.endedAt.slice(11, 16) : t('admin.ops.open')}</p>
            ))}
            {detail.routes.map((route) => (
              <p key={route.id} className="text-sm">{route.slot} · {route.stops}</p>
            ))}
          </Panel>
          <Panel title={t('admin.ops.payout')}>
            {detail.payout ? (
              <p className="text-sm">{money(detail.payout.expected)} · {money(detail.payout.collected)} · {money(detail.payout.handed)} · {money(detail.payout.variance)}</p>
            ) : (
              <p className="text-sm text-[#4A5A52]">{t('admin.ops.empty')}</p>
            )}
            <p className="mt-2 text-sm">{t('admin.ops.payoutRate')} {money(detail.payoutRatePaisa ?? 0)}</p>
            {canWrite ? (
              <div className="mt-2 grid max-w-sm gap-2">
                <input className={box} value={rate} onChange={(event) => setRate(event.target.value)} placeholder={t('admin.ops.payoutRate')} />
                <Button
                  disabled={!Number.isFinite(Number(rate)) || Number(rate) < 0 || rate.trim().length === 0}
                  onClick={() => void call(`/ops/riders/${detail.id}/rate`, { method: 'POST', body: JSON.stringify({ ratePaisa: Math.round(Number(rate) * 100) }) }).then(() => open(detail.id))}
                >
                  {t('admin.ops.save')}
                </Button>
                <input className={box} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                <input className={box} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
                <Button
                  disabled={from.length === 0 || to.length === 0}
                  onClick={() => void call('/ops/payouts', { method: 'POST', body: JSON.stringify({ riderId: detail.id, from, to }) }).then(async (response) => {
                    const body: unknown = await response.json().catch(() => null);
                    if (!response.ok || typeof body !== 'object' || body === null || !('id' in body) || typeof body.id !== 'string') {
                      setError(messageFrom(locale, body));
                      return;
                    }
                    setStatementId(body.id);
                  })}
                >
                  {t('admin.ops.payoutStatement')}
                </Button>
                {canPay && statementId.length > 0 ? <Button onClick={() => void call(`/ops/payouts/${statementId}/paid`, { method: 'POST', body: '{}' })}>{t('admin.ops.markPaid')}</Button> : null}
              </div>
            ) : null}
          </Panel>
          <Panel title={t('admin.ops.report')}>
            {detail.reports.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.ops.empty')}</p> : null}
            {detail.reports.map((report) => (
              <p key={report.id} className="text-sm">{report.kind} · {report.body}</p>
            ))}
          </Panel>
        </>
      ) : null}
      <Panel title={t('admin.ops.report')}>
        {reports.map((report) => (
          <p key={report.id} className="text-sm">{report.rider} · {report.kind} · {report.body}</p>
        ))}
      </Panel>
    </Stack>
  );
}
