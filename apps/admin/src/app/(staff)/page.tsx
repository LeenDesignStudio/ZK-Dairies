'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

type Today = {
  delivered: number;
  failed: number;
  missed: number;
  active: number;
  invoiced: number;
  collected: number;
  outstanding: number;
  openTickets: number;
};

export default function HomePage() {
  const { session, call } = useSession();
  const { locale, t } = useLocale();
  const [today, setToday] = useState<Today | null>(null);
  const [error, setError] = useState('');
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

  useEffect(() => {
    void (async () => {
      const response = await call('/reports/today');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setToday(body as Today);
    })();
  }, [call, locale]);

  if (!session) {
    return null;
  }
  return (
    <Stack>
      <p className="text-sm font-medium text-muted-foreground">{t('admin.eyebrow')}</p>
      <h1 className="text-3xl font-semibold tracking-tight">{t('admin.title')}</h1>
      <p className="text-muted-foreground">{t('admin.subtitle')}</p>
      <p>
        {t('admin.home.signedIn')} {session.user.name} ({session.user.roles.join(', ')})
      </p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {today ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.deliveries')}</dt><dd className="text-2xl font-semibold">{today.delivered}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.failed')}</dt><dd className="text-2xl font-semibold">{today.failed + today.missed}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.subscribers')}</dt><dd className="text-2xl font-semibold">{today.active}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.invoiced')}</dt><dd className="text-2xl font-semibold">{money(today.invoiced)}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.collected')}</dt><dd className="text-2xl font-semibold">{money(today.collected)}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.outstanding')}</dt><dd className="text-2xl font-semibold">{money(today.outstanding)}</dd></div>
          <div className="rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t('admin.home.tickets')}</dt><dd className="text-2xl font-semibold">{today.openTickets}</dd></div>
        </dl>
      ) : null}
      <div>
        <Button asChild>
          <a href={`${apiUrl}/health`}>{t('admin.openHealth')}</a>
        </Button>
      </div>
    </Stack>
  );
}
