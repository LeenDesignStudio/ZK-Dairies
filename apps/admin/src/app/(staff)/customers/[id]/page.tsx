'use client';

import type { MessageKey } from '@zk/i18n';
import { MessageCircle, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EditCustomer, PauseDialog } from '@/components/customer-dialogs';
import { Badge, DataTable, Notice, buttons } from '@/components/kit';
import { PageHeader, Panel, StatCard, panel } from '@/components/screen';
import { GoogleMapsLink } from '@/components/google-maps-link';
import { StreetMap } from '@/components/street-map';
import { eventDetail, invoiceName, isTrouble, statusName, statusTone, type Customer360 } from '@/lib/customer';
import { initialsOf, useAct, useCan, useLoad, useWords } from '@/lib/page';
import { MessageBody } from '@/components/message-body';

type Profile = {
  counts: { delivered: number; missed: number; pausedDays: number };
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
  invoices: { id: string; number: number; periodStart: string; periodEnd: string; total: number; status: string }[];
  payments: { id: string; amount: number; method: string; status: string; invoiceId: string | null; proof: boolean; at: string }[];
  tickets: { id: string; subject: string; status: string; at: string }[];
  messages: { id: string; direction: string; body: string; at: string }[];
};

const TABS = ['plan', 'deliveries', 'invoices', 'payments', 'tickets', 'chat', 'audit'] as const;
type Tab = (typeof TABS)[number];

export default function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { w, day } = useWords();
  const canWrite = useCan('support.write');
  const profile = useLoad<Profile>(`/customers/${id}`);
  const customer = useLoad<Customer360>(`/ops/customers/${id}`);
  const { busy, error, act } = useAct();
  const [tab, setTab] = useState<Tab>('plan');
  const [open, setOpen] = useState<'edit' | 'pause' | null>(null);
  const [note, setNote] = useState('');
  const who = customer.data;
  const off = profile.data?.subscriptions.some((plan) => plan.status === 'PAUSED' || plan.pauses.length > 0) ?? false;

  const finish = async (text: string) => {
    setOpen(null);
    setNote(text);
    await Promise.all([profile.reload(), customer.reload()]);
  };
  const resume = async () => {
    if (await act('POST', `/ops/customers/${id}/resume`)) {
      await finish(w('ops.cust.resumedDone'));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={who?.name ?? w('ops.customer')} lead={who ? [who.phone, w('ops.cust.since', { date: day(who.since) }), who.conversationId ? 'WhatsApp' : ''].filter(Boolean).join(' · ') : undefined}>
        <Link href={`/customers/${id}/360`} className={buttons.secondary}>{w('ops.cust.full')}</Link>
        {who?.conversationId ? (
          <Link href={`/support?conversation=${who.conversationId}`} className={buttons.secondary}>
            <MessageCircle className="size-4" aria-hidden="true" />
            {w('ops.cust.message')}
          </Link>
        ) : null}
        {canWrite && who ? <button type="button" className={buttons.secondary} onClick={() => setOpen('edit')}>{w('ops.cust.edit')}</button> : null}
        {canWrite && who && who.plans.length > 0 ? (
          off ? (
            <button type="button" className={buttons.primary} disabled={busy} onClick={() => void resume()}><Play className="size-4" aria-hidden="true" />{w('ops.cust.resume')}</button>
          ) : (
            <button type="button" className={buttons.primary} onClick={() => setOpen('pause')}><Pause className="size-4" aria-hidden="true" />{w('ops.cust.pause')}</button>
          )
        ) : null}
      </PageHeader>
      <div role="tablist" className="flex gap-2 overflow-x-auto">
        {TABS.map((item) => (
          <button key={item} type="button" role="tab" aria-selected={tab === item} className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${tab === item ? 'bg-[#0E2218] text-white' : 'text-[#4A5A52] hover:bg-[#F1F4F2]'}`} onClick={() => setTab(item)}>
            {w(`ops.cust.tab.${item}`)}
          </button>
        ))}
      </div>
      {profile.error || customer.error || error ? <Notice tone="danger">{profile.error || customer.error || error}</Notice> : null}
      {note ? <Notice tone="success">{note}</Notice> : null}
      {profile.data && who ? tab === 'plan' ? <Overview profile={profile.data} customer={who} /> : <Records tab={tab} profile={profile.data} conversationId={who.conversationId} /> : null}
      {open === 'edit' && who ? <EditCustomer customer={who} onClose={() => setOpen(null)} onDone={() => void finish(w('ops.saved'))} /> : null}
      {open === 'pause' && who ? <PauseDialog customer={who} onClose={() => setOpen(null)} onDone={() => void finish(w('ops.cust.pausedDone'))} /> : null}
    </div>
  );
}

function Overview({ profile, customer }: { profile: Profile; customer: Customer360 }) {
  const words = useWords();
  const { w, money, number, day } = words;
  const canPay = useCan('billing.write');
  const plan = profile.subscriptions[0];
  const pause = plan?.pauses[0];
  const address = customer.addresses[0];
  const invoice = profile.invoices.find((row) => row.status === 'ISSUED');
  const proof = profile.payments.find((row) => row.proof && row.status === 'PENDING');
  const pin = useMemo(() => (address ? [{ id: address.id, lat: address.lat, lng: address.lng, initials: initialsOf(customer.name), tone: 'onTime' as const, title: address.text }] : []), [address, customer.name]);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-4">
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('ops.cust.tab.plan')}</h2>
          {plan ? (
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-[#0E2218]">{w('ops.cust.everyDay', { qty: plan.qtyPerDay, product: plan.product })}</p>
                <p className="text-sm text-[#4A5A52]">{w('ops.cust.started', { slot: w(plan.slot === 'EVENING' ? 'ops.cust.slot.EVENING' : 'ops.cust.slot.MORNING'), date: day(plan.startDate, true) })}</p>
              </div>
              <Badge tone={pause ? 'warning' : statusTone(plan.status)}>{pause ? w('ops.cust.pausedRange', { range: `${day(pause.from)} – ${day(pause.to)}` }) : statusName(plan.status, words)}</Badge>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#4A5A52]">{w('ops.cust.noPlan')}</p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-3">
            <StatCard label={w('ops.cust.delivered')} value={number(profile.counts.delivered)} />
            <StatCard label={w('ops.cust.missed')} value={number(customer.missed)} />
            <StatCard label={w('ops.cust.pausedDays')} value={number(profile.counts.pausedDays)} />
          </div>
        </section>
        {address ? (
          <section className={panel}>
            <h2 className="text-base font-semibold text-[#0E2218]">{w('ops.cust.address')}</h2>
            <p className="mt-2 text-sm font-semibold text-[#0E2218]">{address.text}</p>
            {address.instructions ? <p className="mt-1.5 text-sm text-[#4A5A52]">{address.instructions}</p> : null}
            <StreetMap className="mt-3 h-[180px]" center={{ lat: address.lat, lng: address.lng }} riders={pin} />
            <GoogleMapsLink className="mt-2.5" lat={address.lat} lng={address.lng} />
          </section>
        ) : null}
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('ops.cust.balance')}</h2>
          <div className="mt-2 space-y-2 text-sm">
            {customer.wallet ? <Line label={w('ops.cust.walletAt')} value={money(customer.wallet.balance)} /> : null}
            {invoice ? (
              <Line label={`${invoiceName(invoice.number)} · ${day(invoice.periodStart)} – ${day(invoice.periodEnd)}`} value={money(invoice.total)} tone="text-[#B45309]" />
            ) : (
              <p className="text-[#4A5A52]">{w('ops.cust.noInvoice')}</p>
            )}
            {proof ? <Line label={w('ops.cust.proof')} value={w('ops.cust.proofWaiting')} /> : null}
          </div>
          {canPay && invoice ? <Link href={`/billing?pay=${invoice.id}`} className={`${buttons.secondary} mt-3`}>{w('ops.cust.record')}</Link> : null}
        </section>
      </div>
      <Panel title={w('ops.cust.activity')}>
        {customer.timeline.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('ops.none')}</p> : null}
        <ul className="space-y-3">
          {customer.timeline.slice(0, 14).map((row, index) => (
            // Several deliveries can be marked in the same second, so the position keeps each key unique.
            <li key={`${row.kind}-${row.at}-${row.amount ?? ''}-${index}`} className="flex gap-2 text-sm">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${isTrouble(row) ? 'bg-[#B45309]' : 'bg-[#00803A]'}`} />
              <span className="w-20 shrink-0 text-xs leading-5 text-[#4A5A52]">{day(row.at, true)}</span>
              <span className="min-w-0 text-[#0E2218]">{w(`ops.cust.e.${row.kind}`)}{eventDetail(row, words) ? <span className="text-[#4A5A52]"> · {eventDetail(row, words)}</span> : null}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Line({ label, value, tone = 'text-[#0E2218]' }: { label: string; value: string; tone?: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-[#4A5A52]">{label}</span>
      <span className={`font-semibold ${tone}`}>{value}</span>
    </p>
  );
}

function Records({ tab, profile, conversationId }: { tab: Exclude<Tab, 'plan'>; profile: Profile; conversationId: string | null }) {
  const words = useWords();
  const { w, money, day, when } = words;
  const status = (row: { status: string }) => <Badge tone={statusTone(row.status)}>{statusName(row.status, words)}</Badge>;
  const slot = (row: { slot: string }) => w(row.slot === 'EVENING' ? 'ops.cust.slot.EVENING' : 'ops.cust.slot.MORNING');
  const none = w('ops.none');
  const st = { key: 'status', label: w('ops.status'), cell: status };
  return (
    <Panel title={w(`ops.cust.tab.${tab}`)}>
      {tab === 'deliveries' ? (
        <DataTable rows={profile.deliveries} rowKey={(row) => row.id} empty={none} columns={[{ key: 'date', label: w('ops.date'), cell: (row) => day(row.date, true) }, { key: 'slot', label: w('ops.cust.slot'), cell: slot }, { key: 'qty', label: w('ops.cust.qty'), cell: (row) => row.qty }, st]} />
      ) : null}
      {tab === 'invoices' ? (
        <DataTable rows={profile.invoices} rowKey={(row) => row.id} empty={none} columns={[{ key: 'number', label: w('ops.cust.invoice'), cell: (row) => <Link className={buttons.link} href={`/billing/${row.id}`}>{invoiceName(row.number)}</Link> }, { key: 'period', label: w('ops.cust.period'), cell: (row) => `${day(row.periodStart)} – ${day(row.periodEnd)}` }, { key: 'total', label: w('ops.cust.total'), cell: (row) => money(row.total) }, st]} />
      ) : null}
      {tab === 'payments' ? (
        <DataTable rows={profile.payments} rowKey={(row) => row.id} empty={none} columns={[{ key: 'at', label: w('ops.date'), cell: (row) => when(row.at) }, { key: 'amount', label: w('ops.amount'), cell: (row) => money(row.amount) }, { key: 'method', label: w('ops.cust.method'), cell: (row) => w(`ops.cust.m.${row.method}` as MessageKey) }, st]} />
      ) : null}
      {tab === 'tickets' ? (
        <DataTable rows={profile.tickets} rowKey={(row) => row.id} empty={none} columns={[{ key: 'at', label: w('ops.date'), cell: (row) => when(row.at) }, { key: 'subject', label: w('ops.cust.subject'), cell: (row) => row.subject }, st]} />
      ) : null}
      {tab === 'audit' ? (
        <DataTable
          rows={profile.subscriptions.flatMap((plan) => plan.changes.map((change) => ({ ...change, product: plan.product }))).sort((left, right) => right.at.localeCompare(left.at))}
          rowKey={(row) => row.id}
          empty={none}
          columns={[{ key: 'at', label: w('ops.date'), cell: (row) => when(row.at) }, { key: 'change', label: w('ops.cust.change'), cell: (row) => `${row.qtyPerDay} × ${row.product} · ${slot(row)} · ${w(`ops.cust.source.${row.source}` as MessageKey)}` }, st]}
        />
      ) : null}
      {tab === 'chat' ? (
        <div className="space-y-2.5">
          {profile.messages.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('ops.cust.noMessages')}</p> : null}
          {profile.messages.map((message) => {
            const mine = message.direction !== 'INBOUND';
            return (
              <div key={message.id} className={`max-w-[70%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-line ${mine ? 'ms-auto bg-[#D3ECDC]' : 'bg-[#F1F4F2]'}`}>
                <MessageBody body={message.body} className="" />
                <span className="mt-1 block text-xs text-[#4A5A52]">{w(mine ? 'ops.cust.from.team' : 'ops.cust.from.customer')} · {when(message.at)}</span>
              </div>
            );
          })}
          {conversationId ? <Link className={buttons.link} href={`/support?conversation=${conversationId}`}>{w('ops.cust.thread')}</Link> : null}
        </div>
      ) : null}
    </Panel>
  );
}
