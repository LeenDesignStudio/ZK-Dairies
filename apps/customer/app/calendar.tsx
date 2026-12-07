import { t } from '@zk/i18n';
import { Body, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { remember } from '../src/cache';
import { authed, loadStops, type Stop } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, Go, useToken } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';

export default function CalendarScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [rows, setRows] = useState<Stop[]>([]);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void remember(deviceStore(), 'calendar', () => authed(loadStops))
      .then((result) => {
        if (!active) {
          return;
        }
        setRows(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.calendar')}</Title>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      {rows.length === 0 ? <Body>{t(locale, 'app.noDelivery')}</Body> : null}
      {rows.map((row) => (
        <Go
          key={row.id}
          href={`/delivery/${row.id}`}
          label={`${row.date} · ${row.product} · ${row.qty} · ${row.slot === 'EVENING' ? t(locale, 'app.evening') : t(locale, 'app.morning')} · ${statusLabel(locale, row.status)}`}
        />
      ))}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Back locale={locale} />
    </Page>
  );
}
