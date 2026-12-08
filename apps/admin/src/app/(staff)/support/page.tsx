'use client';

import { Stack } from '@zk/ui';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { PageHeader, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Waiting = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  lastBody: string;
  windowOpen: boolean;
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
  tickets: Ticket[];
  templates: { name: string; language: string }[];
  agents: { id: string; name: string }[];
  customers: { id: string; name: string; phone: string }[];
};

type Thread = {
  id: string;
  name: string;
  phone: string;
  handoff: string;
  windowOpen: boolean;
  messages: { id: string; direction: string; body: string; at: string }[];
};

const inputClass = 'mt-1 h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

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
  const [selected, setSelected] = useState(search.get('conversation') ?? '');
  const [ticketId, setTicketId] = useState('');
  const [notes, setNotes] = useState<{ id: string; body: string; author: string }[]>([]);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [template, setTemplate] = useState('');
  const [note, setNote] = useState('');
  const [reload, setReload] = useState(0);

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
      setSelected((current) => current || next.waiting[0]?.id || '');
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

  const ticket = inbox?.tickets.find((row) => row.id === ticketId);

  return (
    <Stack>
      <PageHeader title={t('admin.support.title')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[18rem_minmax(0,1fr)_22rem]">
        <section className={panel}>
          <h2 className="mb-2 font-medium">{t('admin.support.waiting')} ({inbox?.waiting.length ?? 0})</h2>
          {inbox && inbox.waiting.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.support.waitingEmpty')}</p> : null}
          <ul className="flex flex-col gap-2">
            {inbox?.waiting.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className={`w-full rounded-md border px-2 py-2 text-start text-sm ${selected === row.id ? 'border-primary' : ''}`}
                  onClick={() => setSelected(row.id)}
                >
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-muted-foreground">{row.lastBody}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className={panel}>
          {thread ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-medium">{thread.name} · {thread.phone}</h2>
                {canWrite ? (
                  <Button type="button" variant="outline" onClick={() => void send(`/support/conversations/${thread.id}/return`, {})}>{t('admin.support.return')}</Button>
                ) : null}
              </div>
              <div className="mb-3 flex max-h-80 flex-col gap-2 overflow-y-auto text-sm">
                {thread.messages.map((message) => (
                  <p key={message.id} className={message.direction === 'OUTBOUND' ? 'text-end' : ''}>
                    <span className="text-muted-foreground">{message.direction === 'OUTBOUND' ? t('admin.support.agent') : t('admin.support.customer')} </span>
                    {message.body}
                  </p>
                ))}
              </div>
              {canWrite && thread.windowOpen ? (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void send(`/support/conversations/${thread.id}/reply`, { body: reply }).then((ok) => {
                      if (ok) {
                        setReply('');
                      }
                    });
                  }}
                >
                  <input className={inputClass} value={reply} onChange={(event) => setReply(event.target.value)} placeholder={t('admin.support.replyPlaceholder')} required />
                  <Button type="submit">{t('admin.support.send')}</Button>
                </form>
              ) : null}
              {canWrite && thread && !thread.windowOpen ? (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const [name, language] = template.split('|');
                    void send(`/support/conversations/${thread.id}/reply`, { templateName: name, language, variables: [] });
                  }}
                >
                  <p className="text-sm text-muted-foreground">{t('admin.support.windowClosed')}</p>
                  <select className={inputClass} value={template} onChange={(event) => setTemplate(event.target.value)} required>
                    <option value="">{t('admin.support.template')}</option>
                    {inbox?.templates.map((item) => (
                      <option key={`${item.name}-${item.language}`} value={`${item.name}|${item.language}`}>{item.name} ({item.language})</option>
                    ))}
                  </select>
                  <Button type="submit">{t('admin.support.templateSend')}</Button>
                </form>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t('admin.support.waitingEmpty')}</p>
          )}
        </section>
      <section className={panel}>
        <h2 className="mb-2 font-medium">{t('admin.support.tickets')}</h2>
        {inbox && inbox.tickets.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.support.ticketEmpty')}</p> : null}
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {inbox?.tickets.map((row) => (
            <li key={row.id}>
              <button type="button" className={ticketId === row.id ? 'font-medium text-primary' : ''} onClick={() => setTicketId(row.id)}>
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
              const form = event.currentTarget;
              const data = new FormData(form);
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
              <select name="assignee" className={inputClass} defaultValue={ticket.assigneeId ?? ''}>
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
      </div>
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
            <select name="customerId" className={inputClass} required defaultValue={inbox.customers[0]?.id ?? ''}>
              {inbox.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.support.subject')}
            <input name="subject" className={inputClass} required />
          </label>
          <Select name="category" label={t('admin.support.category')} defaultValue="COMPLAINT" options={['COMPLAINT', 'DELIVERY', 'BILLING', 'OTHER']} />
          <Select name="priority" label={t('admin.support.priority')} defaultValue="NORMAL" options={['LOW', 'NORMAL', 'HIGH']} />
          <label className="text-sm md:col-span-2">
            {t('admin.support.note')}
            <input name="body" className={inputClass} required />
          </label>
          <Button type="submit">{t('admin.support.save')}</Button>
        </form>
      ) : null}
    </Stack>
  );
}

function Select({ name, label, defaultValue, options }: { name: string; label: string; defaultValue: string; options: string[] }) {
  return (
    <label className="text-sm">
      {label}
      <select name={name} className={inputClass} defaultValue={defaultValue}>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
