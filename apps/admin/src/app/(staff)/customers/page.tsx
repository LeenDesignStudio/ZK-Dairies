'use client';

import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type SubscriptionRow = {
  id: string;
  name: string;
  phone: string;
  zone: string;
  product: string;
  qtyPerDay: number;
  slot: string;
  startDate: string;
  status: string;
};

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  area: string;
  address: string;
  status: string;
};

export default function CustomersPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/customers');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      const record = body as { subscriptions?: SubscriptionRow[]; leads?: LeadRow[] };
      setSubscriptions(record.subscriptions ?? []);
      setLeads(record.leads ?? []);
    })();
  }, [call, locale]);

  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t('admin.customers.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {subscriptions.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.zone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.product')}</th>
              <th className="py-2 pe-3">{t('admin.customers.qty')}</th>
              <th className="py-2 pe-3">{t('admin.customers.slot')}</th>
              <th className="py-2 pe-3">{t('admin.customers.start')}</th>
              <th className="py-2">{t('admin.customers.status')}</th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2 pe-3">{row.zone}</td>
                <td className="py-2 pe-3">{row.product}</td>
                <td className="py-2 pe-3">{row.qtyPerDay}</td>
                <td className="py-2 pe-3">{row.slot}</td>
                <td className="py-2 pe-3">{row.startDate}</td>
                <td className="py-2">{t('admin.customers.subscribed')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-xl font-semibold">{t('admin.customers.leads')}</h2>
      {leads.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.leadEmpty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2 pe-3">{t('admin.customers.area')}</th>
              <th className="py-2">{t('admin.customers.status')}</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2 pe-3">{row.area}</td>
                <td className="py-2">{t('admin.customers.outOfZone')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}
