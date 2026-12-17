'use client';

import { useEffect, useState } from 'react';
import { screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Day = { date: string; pouches: number };

export default function HolidaysPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const [days, setDays] = useState<Day[]>([]);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/deliveries');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      const record = body as { days?: Day[]; holidays?: string[] };
      setDays(Array.isArray(record.days) ? record.days.filter((day) => typeof day.date === 'string') : []);
      setHolidays(Array.isArray(record.holidays) ? record.holidays.filter((day) => typeof day === 'string') : []);
      setError('');
    })();
  }, [call, locale]);

  async function toggle(date: string): Promise<void> {
    setPending(date);
    const marked = !holidays.includes(date);
    const response = await call('/deliveries/holidays', {
      method: 'POST',
      body: JSON.stringify({ date, marked }),
    });
    setPending('');
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setHolidays((current) => (marked ? [...current, date] : current.filter((day) => day !== date)));
    setError('');
  }

  const format = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  return (
    <div>
      <h1 className={screenTitle}>{t('admin.deliveries.holiday')}</h1>
      <p className={screenLead}>{t('admin.deliveries.markHoliday')}</p>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      <ul className="mt-6 flex flex-col gap-3">
        {days.map((day) => {
          const marked = holidays.includes(day.date);
          return (
            <li key={day.date} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E9E5] bg-white px-5 py-4">
              <span>
                <span className="block font-medium text-[#0E2218]">{format.format(new Date(`${day.date}T00:00:00.000Z`))}</span>
                <span className="text-sm text-[#4A5A52]">{marked ? t('admin.deliveries.holiday') : t('admin.deliveries.deliveries')}</span>
              </span>
              {canWrite ? (
                <Button variant={marked ? 'outline' : 'default'} disabled={pending === day.date} onClick={() => void toggle(day.date)}>
                  {marked ? t('admin.deliveries.clearHoliday') : t('admin.deliveries.markHoliday')}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
