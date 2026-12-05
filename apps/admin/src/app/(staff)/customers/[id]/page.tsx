'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Profile = {
  id: string;
  name: string;
  phone: string;
  language: string;
  status: string;
  balancePaisa: number;
  handoff: string;
  windowOpen: boolean;
  conversationId: string | null;
  addresses: { id: string; label: string; text: string; zone: string; instructions: string }[];
  subscriptions: {
    id: string;
    product: string;
    qtyPerDay: number;
    slot: string;
    status: string;
    startDate: string;
    changes: { id: string; qtyPerDay: number; slot: string; status: string; source: string; at: string }[];
  }[];
  deliveries: { id: string; date: string; slot: string; qty: number; status: string }[];
  invoices: { id: string; periodStart: string; periodEnd: string; total: number; status: string }[];
  payments: { id: string; amount: number; method: string; status: string; at: string }[];
  tickets: { id: string; subject: string; status: string; category: string; priority: string; assignee: string; slaDueAt: string | null; overdue: boolean }[];
  messages: { id: string; direction: string; body: string; at: string }[];
};

export default function CustomerProfilePage() {
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) {
      return;
    }
    void (async () => {
      const response = await call(`/customers/${id}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setProfile(body as Profile);
    })();
  }, [call, id, locale]);

  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

  return (
    <Stack>
      <Link className="text-sm text-primary underline-offset-4 hover:underline" href="/customers">{t('admin.customers.back')}</Link>
      <h1 className="text-2xl font-semibold">{profile?.name ?? t('admin.customers.profile')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {profile ? (
        <>
          <section className="grid gap-2 rounded-lg border p-3 text-sm md:grid-cols-2">
            <p>{t('admin.customers.phone')}: {profile.phone}</p>
            <p>{t('admin.customers.status')}: {profile.status}</p>
            <p>{t('admin.customers.balance')}: {money(profile.balancePaisa)}</p>
            <p>{profile.windowOpen ? t('admin.customers.windowOpen') : t('admin.customers.windowClosed')}</p>
            {profile.conversationId ? (
              <Link className="text-primary underline-offset-4 hover:underline" href={`/support?conversation=${profile.conversationId}`}>
                {t('admin.customers.openInbox')}
              </Link>
            ) : null}
          </section>
          <Section title={t('admin.customers.addresses')}>
            {profile.addresses.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
            {profile.addresses.map((address) => (
              <p key={address.id}>{address.label}: {address.text} ({address.zone}) {address.instructions}</p>
            ))}
          </Section>
          <Section title={t('admin.customers.subscriptions')}>
            {profile.subscriptions.map((subscription) => (
              <div key={subscription.id} className="mb-2">
                <p>{subscription.product} · {subscription.qtyPerDay} · {subscription.slot} · {subscription.status} · {subscription.startDate}</p>
                {subscription.changes.map((change) => (
                  <p key={change.id} className="text-muted-foreground">{change.at.slice(0, 16).replace('T', ' ')} · {change.source} · {change.qtyPerDay} · {change.slot} · {change.status}</p>
                ))}
              </div>
            ))}
          </Section>
          <Section title={t('admin.customers.deliveries')}>
            {profile.deliveries.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
            {profile.deliveries.map((delivery) => (
              <p key={delivery.id}>{delivery.date} · {delivery.slot} · {delivery.qty} · {delivery.status}</p>
            ))}
          </Section>
          <Section title={t('admin.customers.invoices')}>
            {profile.invoices.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
            {profile.invoices.map((invoice) => (
              <p key={invoice.id}>{invoice.periodStart} – {invoice.periodEnd} · {money(invoice.total)} · {invoice.status}</p>
            ))}
          </Section>
          <Section title={t('admin.customers.payments')}>
            {profile.payments.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
            {profile.payments.map((payment) => (
              <p key={payment.id}>{payment.at.slice(0, 16).replace('T', ' ')} · {money(payment.amount)} · {payment.method} · {payment.status}</p>
            ))}
          </Section>
          <Section title={t('admin.customers.tickets')}>
            {profile.tickets.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
            {profile.tickets.map((ticket) => (
              <p key={ticket.id}>{ticket.subject} · {ticket.category} · {ticket.priority} · {ticket.status}{ticket.overdue ? ` · ${t('admin.support.overdue')}` : ''}</p>
            ))}
          </Section>
          <Section title={t('admin.customers.conversation')}>
            {profile.messages.length === 0 ? <Empty label={t('admin.customers.noMessages')} /> : null}
            {profile.messages.map((message) => (
              <p key={message.id}><span className="text-muted-foreground">{message.direction}</span> {message.body}</p>
            ))}
          </Section>
        </>
      ) : null}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border p-3 text-sm">
      <h2 className="mb-2 font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="text-muted-foreground">{label}</p>;
}
