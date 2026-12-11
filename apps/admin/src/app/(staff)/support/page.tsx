'use client';

import type { MessageKey } from '@zk/i18n';
import { formatPaisa } from '@zk/shared';
import { FileText, Send } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Waiting = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  lastBody: string;
  lastAt: string | null;
  windowOpen: boolean;
  handoff: string;
};

type Ticket = {
  id: string;
  customerId: string;
  name: string;
  subject: string;
  status: string;
  category: string;
  priority: string;
  assigneeId: string | null;
  assignee: string;
  overdue: boolean;
};

type Inbox = {
  waiting: Waiting[];
  chats?: Waiting[];
  tickets: Ticket[];
  templates: { name: string; language: string }[];
  agents: { id: string; name: string }[];
  customers: { id: string; name: string; phone: string }[];
};

type Thread = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  handoff: string;
  windowOpen: boolean;
  messages: { id: string; direction: string; body: string; at: string }[];
};

type Side = {
  zone: string;
  qty: number;
  unit: string;
  slot: string;
  paused: boolean;
  balancePaisa: number;
};

type Filter = 'needs' | 'mine' | 'all';

const inputClass = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

export default function SupportPage() {
  return (
    <Suspense fallback={null}>
      <SupportInbox />
    </Suspense>
  );
}

function SupportInbox() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const search = useSearchParams();
  const canWrite = session?.user.permissions.includes('support.write') ?? false;
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [selected, setSelected] = useState(search.get('conversation') ?? '');
  const [filter, setFilter] = useState<Filter>('needs');
  const [ticketId, setTicketId] = useState('');
  const [notes, setNotes] = useState<{ id: string; body: string; author: string }[]>([]);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [template, setTemplate] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [note, setNote] = useState('');
  const [reload, setReload] = useState(0);
  const lang = locale === 'ur' ? 'ur' : 'en';

  useEffect(() => {
    void (async () => {
      const response = await call('/support');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      const next = body as Inbox;
      setInbox(next);
      setSelected((current) => current || next.waiting[0]?.id || next.chats?.[0]?.id || '');
      setTicketId((current) => current || next.tickets[0]?.id || '');
    })();
  }, [call, locale, reload]);

  useEffect(() => {
    if (!selected) {
      setThread(null);
      return;
    }
    void (async () => {
      const response = await call(`/support/conversations/${selected}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setThread(body as Thread);
    })();
  }, [call, locale, selected, reload]);

  useEffect(() => {
    if (!thread?.customerId) {
      setSide(null);
      return;
    }
    void (async () => {
      const response = await call(`/customers/${thread.customerId}`);
      const body: unknown = await response.json().catch(() => null);
      setSide(response.ok ? readSide(body) : null);
    })();
  }, [call, thread?.customerId]);

  useEffect(() => {
    if (!ticketId) {
      setNotes([]);
      return;
    }
    void (async () => {
      const response = await call(`/support/tickets/${ticketId}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        return;
      }
      const record = body as { notes?: { id: string; body: string; author: string }[] };
      setNotes(record.notes ?? []);
    })();
  }, [call, ticketId, reload]);

  async function send(path: string, payload: unknown, method = 'POST'): Promise<boolean> {
    setError('');
    const response = await call(path, { method, body: JSON.stringify(payload) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return false;
    }
    setReload((value) => value + 1);
    return true;
  }

  const chats = inbox?.chats ?? inbox?.waiting ?? [];
  const needs = chats.filter((row) => row.handoff === 'HUMAN');
  const mineIds = new Set((inbox?.tickets ?? []).filter((row) => row.assigneeId === session?.user.id).map((row) => row.customerId));
  const visible = filter === 'needs' ? needs : filter === 'mine' ? chats.filter((row) => mineIds.has(row.customerId)) : chats;
  const openTicket = thread ? inbox?.tickets.find((row) => row.customerId === thread.customerId && (row.status === 'OPEN' || row.status === 'IN_PROGRESS')) : undefined;
  const ticket = inbox?.tickets.find((row) => row.id === ticketId);

  return (
    <div className="space-y-4">
      <div>
        <h1 className={screenTitle}>{t('admin.support.title')}</h1>
        <p className={screenLead}>
          {t('admin.support.lead')} · {needs.length} {t('admin.support.waitingFor')}
        </p>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid items-start gap-3 min-[680px]:grid-cols-[13rem_minmax(0,1fr)_14rem]">
        <section className={`${panel} p-3`}>
          <div className="mb-3 flex flex-wrap gap-1 text-xs">
            <FilterPill active={filter === 'needs'} label={`${t('admin.support.needsPerson')} · ${needs.length}`} onClick={() => setFilter('needs')} />
            <FilterPill active={filter === 'mine'} label={t('admin.support.mine')} onClick={() => setFilter('mine')} />
            <FilterPill active={filter === 'all'} label={t('admin.support.all')} onClick={() => setFilter('all')} />
          </div>
          {visible.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.support.waitingEmpty')}</p> : null}
          <ul className="flex max-h-[32rem] flex-col gap-1 overflow-y-auto">
            {visible.map((row) => {
              const linked = inbox?.tickets.find((item) => item.customerId === row.customerId && item.status !== 'CLOSED');
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    className={`w-full rounded-xl px-3 py-2 text-start text-sm ${selected === row.id ? 'bg-[#EAF5EE]' : 'hover:bg-[#F6F8F7]'}`}
                    onClick={() => setSelected(row.id)}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[#0E2218]">{row.name}</span>
                      <span className="text-xs text-[#4A5A52]">{row.lastAt ? clock(row.lastAt, lang) : ''}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[#4A5A52]">{row.lastBody}</span>
                    {linked ? <TicketChip category={linked.category} label={linked.subject} translate={t} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section className={`flex min-h-[32rem] flex-col ${panel}`}>
          {thread ? (
            <>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#0E2218]">{thread.name}</h2>
                  <p className="text-xs text-[#4A5A52]">
                    {t('admin.customers.conversation')} · {thread.windowOpen ? t('admin.support.windowOpen') : t('admin.customers.windowClosed')}
                    {openTicket ? ` · ${openTicket.subject}` : ''}
                  </p>
                </div>
                {canWrite ? (
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => void send(`/support/conversations/${thread.id}/return`, {})}>{t('admin.support.return')}</Button>
                    {openTicket ? (
                      <Button type="button" onClick={() => void send(`/support/tickets/${openTicket.id}`, { status: 'RESOLVED' }, 'PATCH')}>{t('admin.support.resolve')}</Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-1 flex-col gap-2 overflow-y-auto rounded-xl bg-[#F6F8F7] p-3 text-sm">
                {thread.messages.map((message) => (
                  <p key={message.id} className={`max-w-[80%] rounded-2xl px-3 py-2 ${message.direction === 'INBOUND' ? 'bg-white text-[#0E2218]' : 'ms-auto bg-[#EAF5EE] text-[#0E2218]'}`}>
                    {message.direction === 'OUTBOUND' ? <span className="mb-1 block text-xs text-[#4A5A52]">{t('admin.support.agent')}</span> : null}
                    {message.body}
                  </p>
                ))}
                {thread.handoff === 'HUMAN' ? (
                  <p className="mx-auto rounded-full bg-[#FFF6E8] px-3 py-1 text-xs text-[#C56A1A]">
                    {t('admin.support.handed')}{openTicket?.assignee ? ` · ${openTicket.assignee}` : ''}
                  </p>
                ) : null}
              </div>
              {canWrite ? (
                <div className="mt-3 space-y-2">
                  {templatesOpen || !thread.windowOpen ? (
                    <form
                      className="flex flex-col gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const [name, language] = template.split('|');
                        void send(`/support/conversations/${thread.id}/reply`, { templateName: name, language, variables: [] });
                      }}
                    >
                      {!thread.windowOpen ? <p className="text-xs text-[#4A5A52]">{t('admin.support.windowClosed')}</p> : null}
                      <select className={inputClass} value={template} onChange={(event) => setTemplate(event.target.value)} required>
                        <option value="">{t('admin.support.template')}</option>
                        {inbox?.templates.map((item) => (
                          <option key={`${item.name}-${item.language}`} value={`${item.name}|${item.language}`}>{item.name} ({item.language})</option>
                        ))}
                      </select>
                      <Button type="submit">{t('admin.support.templateSend')}</Button>
                    </form>
                  ) : null}
                  {thread.windowOpen ? (
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void send(`/support/conversations/${thread.id}/reply`, { body: reply }).then((ok) => {
                          if (ok) {
                            setReply('');
                          }
                        });
                      }}
                    >
                      <Button type="button" variant="outline" onClick={() => setTemplatesOpen((open) => !open)}>
                        <FileText aria-hidden="true" />
                        {t('admin.support.templates')}
                      </Button>
                      <input className={inputClass} value={reply} onChange={(event) => setReply(event.target.value)} placeholder={t('admin.support.typeReply')} required />
                      <Button type="submit">
                        <Send aria-hidden="true" />
                        {t('admin.support.send')}
                      </Button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-[#4A5A52]">{t('admin.support.waitingEmpty')}</p>
          )}
        </section>
        <section className={`${panel} text-sm`}>
          {thread ? (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-[#EAF5EE] text-sm font-semibold text-[#00803A]">{initials(thread.name)}</span>
                <div>
                  <p className="font-semibold text-[#0E2218]">{thread.name}</p>
                  <p className="text-[#4A5A52]">{side?.zone || thread.phone}</p>
                </div>
              </div>
              {side?.unit ? (
                <div className="mt-4">
                  <p className="text-xs uppercase tracking-wide text-[#4A5A52]">{t('admin.customers.subscription')}</p>
                  <p className="mt-1 font-medium text-[#0E2218]">
                    {side.qty} × {side.unit} · {side.slot === 'EVENING' ? t('admin.deliveries.evening') : t('admin.deliveries.morning')}
                  </p>
                  {side.paused ? <p className="mt-1 text-[#C56A1A]">{t('admin.status.paused')}</p> : null}
                </div>
              ) : null}
              <div className="mt-4">
                <p className="text-xs uppercase tracking-wide text-[#4A5A52]">{t('admin.customers.balance')}</p>
                <p className={`mt-1 font-semibold ${side && side.balancePaisa > 0 ? 'text-[#C56A1A]' : 'text-[#0E2218]'}`}>{formatPaisa(side?.balancePaisa ?? 0, lang)}</p>
              </div>
              <Link className="mt-4 inline-block font-medium text-[#00803A]" href={`/customers/${thread.customerId}`}>{t('admin.support.openProfile')}</Link>
            </>
          ) : (
            <p className="text-[#4A5A52]">{t('admin.support.waitingEmpty')}</p>
          )}
        </section>
      </div>
      <section className={panel}>
        <h2 className="mb-2 font-medium">{t('admin.support.tickets')}</h2>
        {inbox && inbox.tickets.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.support.ticketEmpty')}</p> : null}
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {inbox?.tickets.map((row) => (
            <li key={row.id}>
              <button type="button" className={ticketId === row.id ? 'font-medium text-[#00803A]' : ''} onClick={() => setTicketId(row.id)}>
                {row.name}: {row.subject} · {row.status}{row.overdue ? ` · ${t('admin.support.overdue')}` : ''}
              </button>
            </li>
          ))}
        </ul>
        {ticket && canWrite ? (
          <form
            key={ticket.id}
            className="mb-3 grid gap-2 md:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void send(`/support/tickets/${ticket.id}`, {
                status: String(data.get('status')),
                priority: String(data.get('priority')),
                category: String(data.get('category')),
                assigneeId: String(data.get('assignee') || '') || null,
              }, 'PATCH');
            }}
          >
            <Select name="status" label={t('admin.support.status')} defaultValue={ticket.status} options={['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']} />
            <Select name="priority" label={t('admin.support.priority')} defaultValue={ticket.priority} options={['LOW', 'NORMAL', 'HIGH']} />
            <Select name="category" label={t('admin.support.category')} defaultValue={ticket.category} options={['COMPLAINT', 'DELIVERY', 'BILLING', 'OTHER']} />
            <label className="text-sm">
              {t('admin.support.assignee')}
              <select name="assignee" className={`mt-1 ${inputClass}`} defaultValue={ticket.assigneeId ?? ''}>
                <option value="">{t('admin.support.unassigned')}</option>
                {inbox?.agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>{agent.name}</option>
                ))}
              </select>
            </label>
            <Button type="submit">{t('admin.support.save')}</Button>
          </form>
        ) : null}
        {notes.map((item) => (
          <p key={item.id} className="text-sm">{item.author}: {item.body}</p>
        ))}
        {ticket && canWrite ? (
          <form
            className="mt-2 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send(`/support/tickets/${ticket.id}/notes`, { body: note }).then((ok) => {
                if (ok) {
                  setNote('');
                }
              });
            }}
          >
            <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('admin.support.note')} required />
            <Button type="submit">{t('admin.support.addNote')}</Button>
          </form>
        ) : null}
      </section>
      {canWrite && inbox ? (
        <form
          className={`grid gap-2 md:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            void send('/support/tickets', {
              customerId: String(data.get('customerId')),
              subject: String(data.get('subject')),
              category: String(data.get('category')),
              priority: String(data.get('priority')),
              body: String(data.get('body')),
            }).then(() => form.reset());
          }}
        >
          <h2 className="font-medium md:col-span-2">{t('admin.support.newTicket')}</h2>
          <label className="text-sm">
            {t('admin.support.customer')}
            <select name="customerId" className={`mt-1 ${inputClass}`} required defaultValue={inbox.customers[0]?.id ?? ''}>
              {inbox.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.support.subject')}
            <input name="subject" className={`mt-1 ${inputClass}`} required />
          </label>
          <Select name="category" label={t('admin.support.category')} defaultValue="COMPLAINT" options={['COMPLAINT', 'DELIVERY', 'BILLING', 'OTHER']} />
          <Select name="priority" label={t('admin.support.priority')} defaultValue="NORMAL" options={['LOW', 'NORMAL', 'HIGH']} />
          <label className="text-sm md:col-span-2">
            {t('admin.support.note')}
            <input name="body" className={`mt-1 ${inputClass}`} required />
          </label>
          <Button type="submit">{t('admin.support.save')}</Button>
        </form>
      ) : null}
    </div>
  );
}

function FilterPill({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`rounded-full px-2.5 py-1 ${active ? 'bg-[#0E2218] text-white' : 'text-[#4A5A52]'}`} onClick={onClick}>
      {label}
    </button>
  );
}

function TicketChip({ category, label, translate }: { category: string; label: string; translate: (key: MessageKey) => string }) {
  const tone = category === 'DELIVERY' ? 'bg-[#FFF6E8] text-[#C56A1A]' : category === 'COMPLAINT' ? 'bg-[#FDECEC] text-[#C24141]' : category === 'BILLING' ? 'bg-[#EAF5EE] text-[#00803A]' : 'bg-[#F3EEFF] text-[#6D28D9]';
  const keys: Record<string, MessageKey> = {
    DELIVERY: 'admin.support.catDelivery',
    COMPLAINT: 'admin.support.catComplaint',
    BILLING: 'admin.support.catBilling',
    OTHER: 'admin.support.catOther',
  };
  const key = keys[category];
  const name = key ? translate(key) : category;
  return <span className={`mt-1 inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-xs ${tone}`}>{name} · {label}</span>;
}

function Select({ name, label, defaultValue, options }: { name: string; label: string; defaultValue: string; options: string[] }) {
  return (
    <label className="text-sm">
      {label}
      <select name={name} className={`mt-1 ${inputClass}`} defaultValue={defaultValue}>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function readSide(body: unknown): Side | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const record = body as { balancePaisa?: unknown; addresses?: unknown; subscriptions?: unknown };
  const address = Array.isArray(record.addresses) ? record.addresses[0] : undefined;
  const zone = address && typeof address === 'object' && address !== null && 'zone' in address && typeof address.zone === 'string' ? address.zone : '';
  const subscription = Array.isArray(record.subscriptions) ? record.subscriptions[0] : undefined;
  let plan = '';
  let paused = false;
  if (subscription && typeof subscription === 'object' && subscription !== null) {
    const row = subscription as { product?: unknown; qtyPerDay?: unknown; slot?: unknown; status?: unknown };
    const unit = typeof row.product === 'string' ? row.product.split(' ').at(-1) ?? row.product : '';
    const qty = typeof row.qtyPerDay === 'number' ? row.qtyPerDay : 0;
    const slot = typeof row.slot === 'string' ? row.slot : '';
    plan = unit;
    paused = row.status === 'PAUSED';
    return { zone, qty, unit, slot, paused, balancePaisa: typeof record.balancePaisa === 'number' ? record.balancePaisa : 0 };
  }
  return { zone, qty: 0, unit: plan, slot: '', paused, balancePaisa: typeof record.balancePaisa === 'number' ? record.balancePaisa : 0 };
}

function initials(name: string): string {
  const parts = name.split(' ').filter(Boolean);
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
}

function clock(iso: string, locale: 'en' | 'ur'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(date);
}
