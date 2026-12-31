'use client';

import { Lock } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { rupeesToPaisa } from '@/lib/money';
import { useWords } from '@/lib/page';
import { messageFrom, useSession } from '@/lib/session';
import { usePaged } from '@/components/kit';

type RiderRow = {
  id: string | null;
  riderId: string;
  name: string;
  zone?: string;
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
  stock: { loaded: number; delivered: number; returned: number; damaged?: number; gap: number };
  riders: RiderRow[];
};

type Draft = { handed: string; reason: string; note: string };

const inputClass = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

export default function ReconciliationPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const canCorrect = session?.user.roles.includes('OPS_MANAGER') ?? false;
  const [date, setDate] = useState(karachiToday);
  const [day, setDay] = useState<Day | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const { money } = useWords();

  useEffect(() => {
    void (async () => {
      const response = await call(`/reconciliation?date=${date}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isDay(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setDay(body);
      setDrafts(Object.fromEntries(body.riders.filter((row) => !row.closed && needsExplanation(row)).map((row) => [row.riderId, draftOf(row)])));
    })();
  }, [call, date, locale, reload]);

  function updateDraft(riderId: string, patch: Partial<Draft>): void {
    setDrafts((current) => ({ ...current, [riderId]: { ...(current[riderId] ?? { handed: '0', reason: '', note: '' }), ...patch } }));
  }

  function shown(row: RiderRow): RiderRow {
    const draft = drafts[row.riderId];
    if (!draft || row.closed) {
      return row;
    }
    const handed = rupeesToPaisa(draft.handed);
    if (handed === null || handed < 0) {
      return { ...row, reason: draft.reason, note: draft.note };
    }
    return { ...row, handed, variance: handed - row.expected, reason: draft.reason, note: draft.note };
  }

  const rows = (day?.riders ?? []).map(shown);
  const openRows = rows.filter((row) => !row.closed);
  const needing = openRows.filter((row) => needsExplanation(row));
  const ready = openRows.every((row) => closeAllowed(row));
  const totals = rows.reduce(
    (sum, row) => ({
      expected: sum.expected + row.expected,
      collected: sum.collected + row.collected,
      handed: sum.handed + row.handed,
      variance: sum.variance + row.variance,
    }),
    { expected: 0, collected: 0, handed: 0, variance: 0 },
  );

  async function closeDay(): Promise<void> {
    if (!day || !ready || openRows.length === 0) {
      return;
    }
    setError('');
    for (const row of day.riders.filter((item) => !item.closed)) {
      const draft = drafts[row.riderId];
      const handed = draft ? rupeesToPaisa(draft.handed) : row.handed;
      if (handed === null || handed < 0) {
        setError(t('admin.billing.amountInvalid'));
        return;
      }
      const response = await call('/reconciliation/close', {
        method: 'POST',
        body: JSON.stringify({
          date,
          riderId: row.riderId,
          handed,
          reason: draft?.reason ?? row.reason,
          note: draft?.note ?? row.note,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(locale, body));
        setReload((value) => value + 1);
        return;
      }
    }
    setReload((value) => value + 1);
  }

  function onCorrect(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const handed = rupeesToPaisa(String(data.get('handed') ?? ''));
    if (handed === null || handed < 0) {
      setError(t('admin.billing.amountInvalid'));
      return;
    }
    void (async () => {
      setError('');
      const response = await call(`/reconciliation/${String(data.get('id'))}`, {
        method: 'PATCH',
        body: JSON.stringify({
          handed,
          reason: String(data.get('reason') ?? ''),
          note: String(data.get('note') ?? ''),
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(locale, body));
        return;
      }
      setReload((value) => value + 1);
    })();
  }

  const closedRiders = day?.riders.filter((row) => row.closed) ?? [];
  const damaged = day?.stock.damaged ?? 0;

  const page = usePaged(rows);
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.reconciliation.title')}</h1>
          <p className={screenLead}>
            {dayLabel(date, locale)} · {t('admin.reconciliation.lead')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input className="h-10 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          {needing.length > 0 ? (
            <span className="rounded-full bg-[#FFF6E8] px-3 py-1 text-sm font-medium text-[#C56A1A]">
              {needing.length} {t('admin.reconciliation.varianceNeeds')}
            </span>
          ) : null}
          {canWrite ? (
            <Button type="button" variant="outline" className="rounded-xl" disabled={!ready || openRows.length === 0} onClick={() => void closeDay()}>
              <Lock className="size-4" aria-hidden="true" />
              {t('admin.reconciliation.close')}
            </Button>
          ) : null}
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label={t('admin.reconciliation.expectedCash')} value={money(totals.expected)} />
        <Metric label={t('admin.reconciliation.collectedBy')} value={money(totals.collected)} />
        <Metric label={t('admin.reconciliation.handed')} value={money(totals.handed)} />
        <Metric label={t('admin.reconciliation.variance')} value={money(totals.variance)} tone={totals.variance === 0 ? undefined : 'alert'} />
      </div>
      <section className={panel}>
        <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.reconciliation.cashByRider')}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-[#4A5A52]">
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.rider')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.expected')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.collected')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.handed')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.variance')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.reconciliation.reason')}</th>
                <th className="py-2 text-end font-medium">{t('admin.reconciliation.status')}</th>
              </tr>
            </thead>
            <tbody>
              {page.shown.map((row) => {
                const explain = !row.closed && needsExplanation(row);
                const state = row.closed && needsExplanation(day?.riders.find((item) => item.riderId === row.riderId) ?? row) ? 'closed' : explain ? 'needs' : 'matched';
                return (
                  <tr key={row.riderId} className="border-b border-[#E2E9E5] last:border-0">
                    <td className="py-3 pe-3 font-medium text-[#0E2218]">{row.zone ? `${row.name} · ${row.zone}` : row.name}</td>
                    <td className="py-3 pe-3">{money(row.expected)}</td>
                    <td className="py-3 pe-3">{money(row.collected)}</td>
                    <td className="py-3 pe-3">
                      {explain && canWrite ? (
                        <input
                          className="h-9 w-28 rounded-lg border border-[#E2E9E5] px-2 text-sm"
                          inputMode="decimal"
                          value={drafts[row.riderId]?.handed ?? rupees(row.handed)}
                          onChange={(event) => updateDraft(row.riderId, { handed: event.target.value })}
                        />
                      ) : (
                        money(row.handed)
                      )}
                    </td>
                    <td className={`py-3 pe-3 ${row.variance < 0 ? 'text-[#C24141]' : ''}`}>{money(row.variance)}</td>
                    <td className="py-3 pe-3">
                      {explain && canWrite ? (
                        <div className="flex min-w-52 flex-col gap-2">
                          <input
                            className={inputClass}
                            placeholder={t('admin.reconciliation.chooseReason')}
                            value={drafts[row.riderId]?.reason ?? ''}
                            onChange={(event) => updateDraft(row.riderId, { reason: event.target.value })}
                          />
                          <input
                            className={inputClass}
                            placeholder={t('admin.reconciliation.note')}
                            value={drafts[row.riderId]?.note ?? ''}
                            onChange={(event) => updateDraft(row.riderId, { note: event.target.value })}
                          />
                        </div>
                      ) : (
                        <span className="text-[#4A5A52]">{row.reason || t('admin.reconciliation.dash')}</span>
                      )}
                    </td>
                    <td className="py-3 text-end">
                      <StatusPill
                        label={state === 'needs' ? t('admin.reconciliation.needsReason') : state === 'closed' ? t('admin.reconciliation.closed') : t('admin.reconciliation.matched')}
                        tone={state}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {page.pager}
        </div>
      </section>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(16rem,22rem)]">
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.reconciliation.stockLead')}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Count label={t('admin.reconciliation.loaded')} value={day?.stock.loaded ?? 0} />
            <Count label={t('admin.reconciliation.delivered')} value={day?.stock.delivered ?? 0} />
            <Count label={t('admin.reconciliation.returned')} value={day?.stock.returned ?? 0} />
            <Count label={t('admin.reconciliation.damaged')} value={damaged} />
            <Count label={t('admin.reconciliation.difference')} value={day?.stock.gap ?? 0} tone={(day?.stock.gap ?? 0) === 0 ? 'clear' : undefined} />
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.reconciliation.rules')}</h2>
          <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.reconciliation.rulesVariance')}</p>
          <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.reconciliation.rulesLocked')}</p>
        </section>
      </div>
      {canCorrect && closedRiders.length > 0 ? (
        <form className={`grid gap-3 sm:grid-cols-2 ${panel}`} onSubmit={onCorrect}>
          <h2 className="font-medium sm:col-span-2">{t('admin.reconciliation.correct')}</h2>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reconciliation.rider')}
            <select name="id" className={`mt-1 ${inputClass}`} required defaultValue={closedRiders[0]?.id ?? ''}>
              {closedRiders.map((row) => (
                <option key={row.id ?? row.riderId} value={row.id ?? ''}>{row.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reconciliation.handed')}
            <input name="handed" className={`mt-1 ${inputClass}`} inputMode="decimal" required />
          </label>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reconciliation.reason')}
            <input name="reason" className={`mt-1 ${inputClass}`} required />
          </label>
          <label className="text-sm text-[#4A5A52]">
            {t('admin.reconciliation.note')}
            <input name="note" className={`mt-1 ${inputClass}`} />
          </label>
          <Button type="submit">{t('admin.reconciliation.correct')}</Button>
        </form>
      ) : null}
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'alert' }) {
  const shell = tone === 'alert' ? 'border-[#F6C7C7] bg-[#FFF5F5]' : 'border-[#E2E9E5] bg-white';
  const color = tone === 'alert' ? 'text-[#C24141]' : 'text-[#0E2218]';
  return (
    <article className={`rounded-2xl border px-4 py-3 ${shell}`}>
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${color}`}>{value}</p>
    </article>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: 'clear' }) {
  const shell = tone === 'clear' ? 'border-[#CDEAD8] bg-[#F3FBF6]' : 'border-[#E2E9E5] bg-white';
  return (
    <article className={`rounded-xl border px-3 py-3 ${shell}`}>
      <p className="text-xs text-[#4A5A52]">{label}</p>
      <p className="mt-1 text-xl font-semibold text-[#0E2218]">{value}</p>
    </article>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'matched' | 'needs' | 'closed' }) {
  const shell = tone === 'needs' ? 'bg-[#FFF6E8] text-[#C56A1A]' : tone === 'closed' ? 'bg-[#F4F7F5] text-[#4A5A52]' : 'bg-[#EAF8EF] text-[#00803A]';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${shell}`}>{label}</span>;
}

function needsExplanation(row: { expected: number; collected: number; handed: number }): boolean {
  return row.handed !== row.expected || row.collected !== row.expected;
}

function closeAllowed(row: { expected: number; collected: number; handed: number; reason: string; note: string }): boolean {
  if (!needsExplanation(row)) {
    return true;
  }
  return row.reason.trim().length > 0 && row.note.trim().length > 0;
}

function draftOf(row: RiderRow): Draft {
  return { handed: rupees(row.handed), reason: row.reason, note: row.note };
}

function rupees(paisa: number): string {
  const whole = Math.trunc(Math.abs(paisa) / 100);
  const fraction = Math.abs(paisa) % 100;
  const text = fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, '0')}`;
  return paisa < 0 ? `-${text}` : text;
}

function isDay(value: unknown): value is Day {
  return typeof value === 'object' && value !== null && 'riders' in value && 'stock' in value && 'date' in value;
}

function karachiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function dayLabel(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}
