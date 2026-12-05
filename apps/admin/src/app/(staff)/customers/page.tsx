'use client';

import type { MessageKey } from '@zk/i18n';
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
  status: 'ACTIVE' | 'PAUSED';
  nextDate: string | null;
  nextStatus: string | null;
};

type ChangeRow = {
  id: string;
  name: string;
  phone: string;
  qtyPerDay: number;
  slot: string;
  status: string;
  source: string;
  at: string;
};

type TicketRow = {
  id: string;
  name: string;
  phone: string;
  subject: string;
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
  const [changes, setChanges] = useState<ChangeRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/customers');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      const record = body as { subscriptions?: SubscriptionRow[]; leads?: LeadRow[]; changes?: ChangeRow[]; tickets?: TicketRow[] };
      setSubscriptions(record.subscriptions ?? []);
      setLeads(record.leads ?? []);
      setChanges(record.changes ?? []);
      setTickets(record.tickets ?? []);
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
              <th className="py-2 pe-3">{t('admin.customers.status')}</th>
              <th className="py-2">{t('admin.customers.next')}</th>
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
                <td className="py-2 pe-3">
                  <StatusPill label={row.status === 'PAUSED' ? t('admin.status.paused') : t('admin.status.active')} tone={row.status === 'PAUSED' ? 'amber' : 'green'} />
                </td>
                <td className="py-2">{row.nextDate ? `${row.nextDate} ${deliveryStatus(row.nextStatus, t)}` : t('admin.customers.none')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-xl font-semibold">{t('admin.customers.history')}</h2>
      {changes.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.historyEmpty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.qty')}</th>
              <th className="py-2 pe-3">{t('admin.customers.slot')}</th>
              <th className="py-2 pe-3">{t('admin.customers.status')}</th>
              <th className="py-2">{t('admin.customers.when')}</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.qtyPerDay}</td>
                <td className="py-2 pe-3">{row.slot}</td>
                <td className="py-2 pe-3">
                  <StatusPill label={row.status === 'PAUSED' ? t('admin.status.paused') : t('admin.status.active')} tone={row.status === 'PAUSED' ? 'amber' : 'green'} />
                </td>
                <td className="py-2">{row.at.slice(0, 16).replace('T', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-xl font-semibold">{t('admin.customers.requests')}</h2>
      {tickets.length === 0 ? <p className="text-muted-foreground">{t('admin.customers.none')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.form.name')}</th>
              <th className="py-2 pe-3">{t('admin.customers.phone')}</th>
              <th className="py-2">{t('admin.customers.requests')}</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.phone}</td>
                <td className="py-2">{row.subject}</td>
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
                <td className="py-2">
                  <StatusPill label={t('admin.customers.outOfZone')} tone="amber" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' }) {
  const color = tone === 'green' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900';
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>;
}

function deliveryStatus(status: string | null, translate: (key: MessageKey) => string): string {
  const keys: Record<string, MessageKey> = {
    SCHEDULED: 'admin.delivery.scheduled',
    SKIPPED: 'admin.delivery.skipped',
    MISSED: 'admin.delivery.missed',
    OUT: 'admin.delivery.out',
    DELIVERED: 'admin.delivery.delivered',
    FAILED: 'admin.delivery.failed',
  };
  const key = status ? keys[status] : undefined;
  return key ? translate(key) : '';
}
