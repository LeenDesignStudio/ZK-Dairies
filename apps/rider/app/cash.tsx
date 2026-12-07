import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError, request } from '../src/api';
import { Page } from '../src/frame';
import { useLocale } from '../src/locale';
import { readSession } from '../src/session';
import { deviceStore } from '../src/store';

type Customer = { id: string; name: string };

export default function CashScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void readSession(deviceStore())
      .then(async (session) => {
        if (!session) {
          router.replace('/');
          return;
        }
        const payload = await request('/run/route', 'GET', session.accessToken);
        if (Array.isArray(payload)) {
          setCustomers(customersOf(payload));
        }
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')));
  }, [locale, router]);

  const send = (path: '/run/cash' | '/run/topup') => {
    const paisa = rupees(amount);
    if (paisa === null || paisa < 1 || customerId.length === 0) {
      setError(t(locale, 'rider.amount'));
      return;
    }
    setError('');
    void readSession(deviceStore())
      .then((session) =>
        request(path, 'POST', session?.accessToken, { customerId, amount: paisa, key: `cash-${Date.now().toString(36)}` }),
      )
      .then(() => router.back())
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : t(locale, 'rider.offline')));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'rider.cash')}</Title>
      {customers.map((customer) => (
        <Button key={customer.id} label={customer.name} onPress={() => setCustomerId(customer.id)} />
      ))}
      {customerId.length > 0 ? <Body>{customers.find((customer) => customer.id === customerId)?.name ?? ''}</Body> : null}
      <Field label={t(locale, 'rider.amount')} value={amount} onChangeText={setAmount} keyboard="decimal-pad" />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.cash')} onPress={() => send('/run/cash')} />
      <Button label={t(locale, 'rider.topUp')} onPress={() => send('/run/topup')} />
      <Button label={t(locale, 'rider.back')} onPress={() => router.back()} />
    </Page>
  );
}

function customersOf(payload: unknown[]): Customer[] {
  const customers = new Map<string, string>();
  for (const route of payload) {
    if (typeof route !== 'object' || route === null || !('stops' in route) || !Array.isArray(route.stops)) {
      continue;
    }
    for (const stop of route.stops) {
      if (typeof stop !== 'object' || stop === null) {
        continue;
      }
      const row = stop as { customerId?: unknown; name?: unknown };
      if (typeof row.customerId === 'string' && typeof row.name === 'string') {
        customers.set(row.customerId, row.name);
      }
    }
  }
  return [...customers.entries()].map(([id, name]) => ({ id, name }));
}

function rupees(text: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) {
    return null;
  }
  const parts = text.trim().split('.');
  const paisa = Number(parts[0] ?? '0') * 100 + Number((parts[1] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(paisa) && paisa <= 100_000_000 ? paisa : null;
}
