import { formatPaisa } from '@zk/shared';
import { t } from '@zk/i18n';
import { Body, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { remember } from '../src/cache';
import { authed, loadBills, type Bill } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';

export default function InvoicesScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [rows, setRows] = useState<Bill[]>([]);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void remember(deviceStore(), 'invoices', () => authed(loadBills))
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
      <Title>{t(locale, 'app.nav.invoices')}</Title>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      {rows.length === 0 ? <Body>{t(locale, 'app.empty')}</Body> : null}
      {rows.map((row) => (
        <Text key={row.id} style={{ fontSize: 18, color: '#0E2218', marginBottom: 12 }}>
          {`${row.from} – ${row.to} · ${formatPaisa(row.total, locale)} · ${statusLabel(locale, row.status)} · ${row.kind}`}
        </Text>
      ))}
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Back locale={locale} />
    </Page>
  );
}
