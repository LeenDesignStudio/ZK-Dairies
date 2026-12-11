'use client';

import type { MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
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
  whatsapp: boolean;
  since: string;
  counts: { delivered: number; missed: number; pausedDays: number };
  addresses: { id: string; label: string; text: string; zone: string; instructions: string }[];
  subscriptions: {
    id: string;
    product: string;
    qtyPerDay: number;
    slot: string;
    status: string;
    startDate: string;
    pauses: { from: string; to: string }[];
    changes: { id: string; qtyPerDay: number; slot: string; status: string; source: string; at: string }[];
  }[];
  deliveries: { id: string; date: string; slot: string; qty: number; status: string }[];
  invoices: { id: string; periodStart: string; periodEnd: string; total: number; status: string }[];
  payments: { id: string; amount: number; method: string; status: string; invoiceId: string | null; proof: boolean; at: string }[];
  tickets: { id: string; subject: string; status: string; category: string; priority: string; assignee: string; slaDueAt: string | null; overdue: boolean; at: string }[];
  messages: { id: string; direction: string; body: string; at: string }[];
  wallet: { id: string; balance: number; entries: { id: string; amount: number; type: string; at: string }[] } | null;
  orders: { id: string; date: string; status: string; total: number }[];
  ratings: { id: string; stars: number; comment: string; at: string }[];
  devices: { id: string; platform: string; at: string }[];
  lastSignIn: string | null;
};

type Tab = 'plan' | 'deliveries' | 'invoices' | 'payments' | 'tickets' | 'chat' | 'audit';

export default function CustomerProfilePage() {
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('plan');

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
  const lang = locale === 'ur' ? 'ur' : 'en';
  const tabs: { key: Tab; label: string }[] = [
    { key: 'plan', label: t('admin.customers.subscription') },
    { key: 'deliveries', label: t('admin.customers.deliveries') },
    { key: 'invoices', label: t('admin.customers.invoices') },
    { key: 'payments', label: t('admin.customers.payments') },
    { key: 'tickets', label: t('admin.customers.tickets') },
    { key: 'chat', label: t('admin.customers.chat') },
    { key: 'audit', label: t('admin.customers.audit') },
  ];
  const plan = profile?.subscriptions[0];
  const address = profile?.addresses[0];
  const invoice = profile?.invoices.find((row) => row.status !== 'VOID');
  const invoicePayments = profile && invoice ? profile.payments.filter((payment) => payment.invoiceId === invoice.id) : [];
  const activity = profile ? activityItems(profile, t) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{profile?.name ?? t('admin.customers.profile')}</h1>
          {profile ? (
            <p className={screenLead}>
              {profile.phone} · {t('admin.customers.sinceLead')} {dayLabel(profile.since, lang, false)}
              {profile.whatsapp ? ` · ${t('admin.customers.conversation')}` : ''}
            </p>
          ) : null}
        </div>
        {profile?.conversationId ? (
          <Button variant="outline" asChild>
            <Link href={`/support?conversation=${profile.conversationId}`}>
              <MessageCircle aria-hidden="true" />
              {t('admin.customers.message')}
            </Link>
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {profile ? (
        <>
          <div className="flex gap-2 overflow-x-auto">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${tab === item.key ? 'bg-[#0E2218] font-medium text-white' : 'text-[#4A5A52]'}`}
                onClick={() => setTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {tab === 'plan' ? (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
              <div className="space-y-4">
                <section className={panel}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.customers.subscription')}</h2>
                      {plan ? (
                        <>
                          <p className="mt-3 text-lg font-semibold text-[#0E2218]">
                            {plan.qtyPerDay} × {plan.product.split(' ').at(-1) ?? plan.product} · {t('admin.customers.everyDay')}
                          </p>
                          <p className="mt-1 text-sm text-[#4A5A52]">
                            {plan.slot === 'EVENING' ? t('admin.deliveries.evening') : t('admin.deliveries.morning')} · {t('admin.customers.started')} {dayLabel(plan.startDate, lang, true)}
                          </p>
                        </>
                      ) : (
                        <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.customers.empty')}</p>
                      )}
                    </div>
                    {plan ? <StatusPill {...planPill(plan, t, lang)} /> : null}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <Count label={t('admin.customers.delivered')} value={profile.counts.delivered} />
                    <Count label={t('admin.customers.missed')} value={profile.counts.missed} tone="amber" />
                    <Count label={t('admin.customers.pausedDays')} value={profile.counts.pausedDays} />
                  </div>
                </section>
                <section className={panel}>
                  <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.customers.address')}</h2>
                  {address ? (
                    <>
                      <p className="mt-3 text-sm text-[#0E2218]">{address.text}</p>
                      {address.instructions ? <p className="mt-1 text-sm text-[#4A5A52]">{address.instructions}</p> : null}
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.customers.none')}</p>
                  )}
                  <div className="mt-4 flex h-36 items-center justify-center rounded-xl bg-[#EAF5EE] text-sm text-[#4A5A52]">
                    {t('admin.customers.mapPreview')}
                  </div>
                </section>
                <section className={panel}>
                  <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.customers.balance')}</h2>
                  <div className="mt-3 flex items-start justify-between gap-3 text-sm">
                    <div>
                      {invoice ? (
                        <p>{dayLabel(invoice.periodStart, lang, false)} – {dayLabel(invoice.periodEnd, lang, false)} · {invoice.status}</p>
                      ) : (
                        <p className="text-[#4A5A52]">{t('admin.customers.none')}</p>
                      )}
                      {invoicePayments.some((payment) => payment.proof && payment.status === 'CONFIRMED') ? <p className="mt-2">{t('admin.customers.proofReceived')}</p> : null}
                    </div>
                    <div className="text-end">
                      <p className="font-semibold text-[#C56A1A]">{money(invoice ? invoice.total : profile.balancePaisa)}</p>
                      {invoicePayments.some((payment) => payment.status === 'PENDING') ? <p className="mt-2 text-[#4A5A52]">{t('admin.customers.proofWaiting')}</p> : null}
                    </div>
                  </div>
                  <Button variant="outline" className="mt-4" asChild>
                    <Link href="/billing">{t('admin.billing.recordPayment')}</Link>
                  </Button>
                </section>
              </div>
              <section className={panel}>
                <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.customers.activity')}</h2>
                {activity.length === 0 ? <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.customers.none')}</p> : null}
                <ul className="mt-3 space-y-3">
                  {activity.map((item) => (
                    <li key={item.id} className="flex gap-2 text-sm">
                      <span className={`mt-1 size-2 shrink-0 rounded-full ${item.tone === 'green' ? 'bg-[#00803A]' : 'bg-[#C56A1A]'}`} />
                      <span>
                        <span className="text-[#4A5A52]">{dayLabel(item.at, lang, true)}</span>
                        <span className="ms-2 text-[#0E2218]">{item.text}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : null}
          {tab === 'deliveries' ? (
            <Section title={t('admin.customers.deliveries')}>
              {profile.deliveries.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
              {profile.deliveries.map((delivery) => (
                <p key={delivery.id}>{dayLabel(delivery.date, lang, false)} · {delivery.slot} · {delivery.qty} · {delivery.status}</p>
              ))}
            </Section>
          ) : null}
          {tab === 'invoices' ? (
            <Section title={t('admin.customers.invoices')}>
              {profile.invoices.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
              {profile.invoices.map((row) => (
                <p key={row.id}>{dayLabel(row.periodStart, lang, false)} – {dayLabel(row.periodEnd, lang, false)} · {money(row.total)} · {row.status}</p>
              ))}
            </Section>
          ) : null}
          {tab === 'payments' ? (
            <Section title={t('admin.customers.payments')}>
              {profile.payments.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
              {profile.payments.map((payment) => (
                <p key={payment.id}>{dayLabel(payment.at, lang, false)} · {money(payment.amount)} · {payment.method} · {payment.status}</p>
              ))}
            </Section>
          ) : null}
          {tab === 'tickets' ? (
            <Section title={t('admin.customers.tickets')}>
              {profile.tickets.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
              {profile.tickets.map((ticket) => (
                <p key={ticket.id}>{ticket.subject} · {ticket.category} · {ticket.priority} · {ticket.status}{ticket.overdue ? ` · ${t('admin.support.overdue')}` : ''}</p>
              ))}
            </Section>
          ) : null}
          {tab === 'audit' ? (
            <>
              <Section title={t('admin.ops.walletLedger')}>
                {profile.wallet ? <p>{money(profile.wallet.balance)}</p> : <Empty label={t('admin.customers.none')} />}
                {profile.wallet?.entries.map((entry) => (
                  <p key={entry.id}>{dayLabel(entry.at, lang, false)} · {entry.type} · {money(entry.amount)}</p>
                ))}
              </Section>
              <Section title={t('admin.ops.orders')}>
                {profile.orders.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
                {profile.orders.map((order) => (
                  <p key={order.id}>{dayLabel(order.date, lang, false)} · {order.status} · {money(order.total)}</p>
                ))}
              </Section>
              <Section title={t('admin.ops.ratings')}>
                {profile.ratings.length === 0 ? <Empty label={t('admin.customers.none')} /> : null}
                {profile.ratings.map((rating) => (
                  <p key={rating.id}>{rating.stars} · {rating.comment}</p>
                ))}
              </Section>
              <Section title={t('admin.ops.devices')}>
                <p>{t('admin.ops.lastSignIn')} {profile.lastSignIn ? dayLabel(profile.lastSignIn, lang, false) : t('admin.customers.none')}</p>
                {profile.devices.map((device) => (
                  <p key={device.id}>{device.platform} · {dayLabel(device.at, lang, false)}</p>
                ))}
              </Section>
            </>
          ) : null}
          {tab === 'chat' ? (
            <Section title={t('admin.customers.conversation')}>
              {profile.messages.length === 0 ? <Empty label={t('admin.customers.noMessages')} /> : null}
              {profile.messages.map((message) => (
                <p key={message.id}><span className="text-[#4A5A52]">{message.direction}</span> {message.body}</p>
              ))}
              {profile.conversationId ? (
                <p className="mt-3">
                  <Link className="text-[#00803A] underline-offset-4 hover:underline" href={`/support?conversation=${profile.conversationId}`}>{t('admin.customers.openInbox')}</Link>
                </p>
              ) : null}
            </Section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${panel} space-y-1 text-sm`}>
      <h2 className="mb-2 text-base font-semibold text-[#0E2218]">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="text-[#4A5A52]">{label}</p>;
}

function Count({ label, value, tone }: { label: string; value: number; tone?: 'amber' }) {
  return (
    <div className="rounded-xl border border-[#E2E9E5] px-3 py-3">
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone === 'amber' ? 'text-[#C56A1A]' : 'text-[#0E2218]'}`}>{value}</p>
    </div>
  );
}

function StatusPill({ label, tone }: { label: string; tone: 'green' | 'amber' }) {
  const color = tone === 'green' ? 'bg-[#EAF8EF] text-[#00803A]' : 'bg-[#FFF6E8] text-[#C56A1A]';
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}>{label}</span>;
}

function planPill(
  plan: Profile['subscriptions'][number],
  translate: (key: 'admin.status.paused' | 'admin.status.active') => string,
  locale: 'en' | 'ur',
): { label: string; tone: 'green' | 'amber' } {
  const pause = plan.pauses[0];
  if (plan.status === 'PAUSED' || pause) {
    const range = pause ? ` ${dayLabel(pause.from, locale, false)}–${dayLabel(pause.to, locale, false)}` : '';
    return { label: `${translate('admin.status.paused')}${range}`, tone: 'amber' };
  }
  return { label: translate('admin.status.active'), tone: 'green' };
}

function activityItems(
  profile: Profile,
  translate: (key: MessageKey) => string,
): { id: string; at: string; tone: 'green' | 'amber'; text: string }[] {
  const items: { id: string; at: string; tone: 'green' | 'amber'; text: string }[] = [];
  for (const ticket of profile.tickets) {
    items.push({ id: ticket.id, at: ticket.at, tone: 'amber', text: `${ticket.subject} · ${ticket.status}` });
  }
  for (const plan of profile.subscriptions) {
    for (const change of plan.changes) {
      const paused = change.status === 'PAUSED';
      items.push({
        id: change.id,
        at: change.at,
        tone: paused ? 'amber' : 'green',
        text: `${paused ? translate('admin.status.paused') : translate('admin.status.active')} · ${change.source}`,
      });
    }
  }
  for (const delivery of profile.deliveries) {
    if (delivery.status !== 'MISSED' && delivery.status !== 'FAILED') {
      continue;
    }
    items.push({ id: delivery.id, at: delivery.date, tone: 'amber', text: `${delivery.status} · ${delivery.qty}` });
  }
  return items.sort((left, right) => right.at.localeCompare(left.at)).slice(0, 12);
}

function dayLabel(iso: string, locale: 'en' | 'ur', withWeekday: boolean): string {
  const date = new Date(iso.includes('T') ? iso : `${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: withWeekday ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    timeZone: iso.includes('T') ? 'Asia/Karachi' : 'UTC',
  }).format(date);
}
