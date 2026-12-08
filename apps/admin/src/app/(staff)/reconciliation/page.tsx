'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader, StatCard, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type RiderRow = {
  id: string | null;
  riderId: string;
  name: string;
  expected: number;
  collected: number;
  handed: number;
  variance: number;
  reason: string;
  note: string;
  closed: boolean;
};

type Day = {
  date: string;
  stock: { loaded: number; delivered: number; returned: number; gap: number };
  riders: RiderRow[];
};

const inputClass = 'mt-1 h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

export default function ReconciliationPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const canCorrect = session?.user.roles.includes('OPS_MANAGER') ?? false;
  const [date, setDate] = useState('2026-12-14');
  const [day, setDay] = useState<Day | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

  useEffect(() => {
    void (async () => {
      const response = await call(`/reconciliation?date=${date}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setDay(body as Day);
    })();
  }, [call, date, locale, reload]);

  async function send(path: string, payload: unknown): Promise<boolean> {
    setError('');
    const response = await call(path, { method: path.endsWith('close') ? 'POST' : 'PATCH', body: JSON.stringify(payload) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return false;
    }
    setReload((value) => value + 1);
    return true;
  }

  function onClose(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void send('/reconciliation/close', {
      date,
      riderId: String(data.get('riderId')),
      handed: Number(data.get('handed')),
      reason: String(data.get('reason') ?? ''),
      note: String(data.get('note') ?? ''),
    }).then((ok) => {
      if (ok) {
        form.reset();
      }
    });
  }

  function onCorrect(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const id = String(data.get('id'));
    void send(`/reconciliation/${id}`, {
      handed: Number(data.get('handed')),
      reason: String(data.get('reason') ?? ''),
      note: String(data.get('note') ?? ''),
    });
  }

  const openRiders = day?.riders.filter((row) => !row.closed) ?? [];
  const closedRiders = day?.riders.filter((row) => row.closed) ?? [];

  return (
    <Stack>
      <PageHeader title={t('admin.reconciliation.title')}>
        <label className="text-sm text-[#4A5A52]">
          {t('admin.reconciliation.date')}
          <input className={inputClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
      </PageHeader>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {day ? (
        <div className="flex flex-wrap gap-3">
          <StatCard label={t('admin.reconciliation.loaded')} value={String(day.stock.loaded)} />
          <StatCard label={t('admin.reconciliation.delivered')} value={String(day.stock.delivered)} tone="green" />
          <StatCard label={t('admin.reconciliation.returned')} value={String(day.stock.returned)} />
          <StatCard label={t('admin.reconciliation.gap')} value={String(day.stock.gap)} tone={day.stock.gap === 0 ? undefined : 'amber'} />
        </div>
      ) : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pe-3">{t('admin.reconciliation.rider')}</th>
              <th className="py-2 pe-3">{t('admin.reconciliation.expected')}</th>
              <th className="py-2 pe-3">{t('admin.reconciliation.collected')}</th>
              <th className="py-2 pe-3">{t('admin.reconciliation.handed')}</th>
              <th className="py-2 pe-3">{t('admin.reconciliation.variance')}</th>
              <th className="py-2">{t('admin.reconciliation.closed')}</th>
            </tr>
          </thead>
          <tbody>
            {day?.riders.map((row) => (
              <tr key={row.riderId} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{money(row.expected)}</td>
                <td className="py-2 pe-3">{money(row.collected)}</td>
                <td className="py-2 pe-3">{money(row.handed)}</td>
                <td className="py-2 pe-3">{money(row.variance)}</td>
                <td className="py-2">{row.closed ? t('admin.reconciliation.closed') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canWrite && openRiders.length > 0 ? (
        <form className={`grid gap-2 md:grid-cols-2 ${panel}`} onSubmit={onClose}>
          <h2 className="font-medium md:col-span-2">{t('admin.reconciliation.close')}</h2>
          <label className="text-sm">
            {t('admin.reconciliation.rider')}
            <select name="riderId" className={inputClass} required defaultValue={openRiders[0]?.riderId ?? ''}>
              {openRiders.map((row) => (
                <option key={row.riderId} value={row.riderId}>{row.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.handed')}
            <input name="handed" className={inputClass} type="number" min={0} required />
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.reason')}
            <input name="reason" className={inputClass} />
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.note')}
            <input name="note" className={inputClass} />
          </label>
          <Button type="submit">{t('admin.reconciliation.close')}</Button>
        </form>
      ) : null}
      {canCorrect && closedRiders.length > 0 ? (
        <form className={`grid gap-2 md:grid-cols-2 ${panel}`} onSubmit={onCorrect}>
          <h2 className="font-medium md:col-span-2">{t('admin.reconciliation.correct')}</h2>
          <label className="text-sm">
            {t('admin.reconciliation.rider')}
            <select name="id" className={inputClass} required defaultValue={closedRiders[0]?.id ?? ''}>
              {closedRiders.map((row) => (
                <option key={row.id ?? row.riderId} value={row.id ?? ''}>{row.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.handed')}
            <input name="handed" className={inputClass} type="number" min={0} required />
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.reason')}
            <input name="reason" className={inputClass} required />
          </label>
          <label className="text-sm">
            {t('admin.reconciliation.note')}
            <input name="note" className={inputClass} />
          </label>
          <Button type="submit">{t('admin.reconciliation.correct')}</Button>
        </form>
      ) : null}
    </Stack>
  );
}
