'use client';

import { Check, FileText, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Dialog } from '@/components/dialog';
import { InboxTabs } from '@/components/inbox-tabs';
import { Notice, buttons, control, usePaged } from '@/components/kit';
import { PageHeader } from '@/components/screen';
import { initialsOf, isoDaysAgo, useAct, useCan, useLoad, useWords } from '@/lib/page';
import { useSession } from '@/lib/session';
import { MessageBody } from '@/components/message-body';

type Chat = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  lastBody: string;
  lastAt: string | null;
  windowOpen: boolean;
  handoff: string;
  ticket: { id: string; number: number; category: string; assigneeId: string | null } | null;
};
type Template = { name: string; language: string; body: string; variables: string[] };
type Inbox = { waiting: Chat[]; chats: Chat[]; templates: Template[]; agents: { id: string; name: string }[] };
type Thread = {
  id: string;
  customerId: string;
  name: string;
  phone: string;
  handoff: string;
  windowOpen: boolean;
  messages: { id: string; direction: string; body: string; at: string; status: string; author: string | null }[];
  zone: string;
  plan: { qty: number; unit: string; slot: string; status: string; pause: { from: string; to: string } | null } | null;
  balance: number;
  invoice: { id: string; number: number; pending: boolean } | null;
  tickets: { id: string; number: number; category: string; status: string }[];
};
type Missed = { id: string; date: string; slot: string; qty: number; unit: string; status: 'FAILED' | 'MISSED' | 'DELIVERED'; amount: number; moved: boolean };
type Filter = 'needs' | 'mine' | 'all';

const ticketName = (number: number) => `T-${String(number).padStart(4, '0')}`;
const chipTone: Record<string, string> = {
  MISSED_DELIVERY: 'bg-[#FEF3C7] text-[#92400E]',
  DELIVERY: 'bg-[#FEF3C7] text-[#92400E]',
  QUALITY: 'bg-[#FDE8E8] text-[#B91C1C]',
  RIDER: 'bg-[#FDE8E8] text-[#B91C1C]',
  COMPLAINT: 'bg-[#FDE8E8] text-[#B91C1C]',
  BILLING: 'bg-[#E0E7FF] text-[#3730A3]',
  ADDRESS: 'bg-[#E0E7FF] text-[#3730A3]',
};
const REFRESH_MS = 15_000;

export default function InboxPage() {
  const { w, number, clock } = useWords();
  const { session } = useSession();
  const canWrite = useCan('support.write');
  const inbox = useLoad<Inbox>('/support');
  const [filter, setFilter] = useState<Filter>('needs');
  const [picked, setPicked] = useState<string | null>(null);
  const chats = inbox.data?.chats ?? [];
  const waiting = inbox.data?.waiting ?? [];
  const shown = filter === 'needs' ? waiting : filter === 'mine' ? chats.filter((chat) => chat.ticket?.assigneeId === session?.user.id) : chats;
  const selected = picked ?? shown[0]?.id ?? null;
  const page = usePaged(shown, 15);
  const reloadInbox = inbox.reload;

  useEffect(() => {
    const timer = setInterval(() => void reloadInbox(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reloadInbox]);

  return (
    <div className="space-y-4">
      <PageHeader title={w('desk.inbox.title')} lead={w('desk.ib.lead', { count: number(waiting.length) })} />
      <InboxTabs active="/support" />
      {inbox.error ? <Notice tone="danger">{inbox.error}</Notice> : null}
      <div className="grid h-[calc(100vh-13rem)] min-h-[34rem] gap-4 lg:grid-cols-[18rem_minmax(0,1fr)_17.5rem]">
        <section className="flex min-h-0 flex-col rounded-2xl border border-[#E2E9E5] bg-white p-3">
          <div className="mb-3 flex flex-wrap gap-1.5 text-xs font-semibold" role="tablist">
            {(['needs', 'mine', 'all'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                className={`rounded-full px-2.5 py-1 ${filter === value ? 'bg-[#0E2218] text-white' : 'bg-[#F1F4F2] text-[#0E2218]'}`}
                onClick={() => {
                  setFilter(value);
                  setPicked(null);
                }}
              >
                {value === 'needs' ? w('desk.ib.needs', { count: number(waiting.length) }) : w(value === 'mine' ? 'desk.ib.mine' : 'desk.ib.all')}
              </button>
            ))}
          </div>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {inbox.data && shown.length === 0 ? <li className="px-2 py-3 text-sm text-[#4A5A52]">{w('desk.ib.empty')}</li> : null}
            {page.shown.map((chat) => (
              <li key={chat.id}>
                <button
                  type="button"
                  aria-current={chat.id === selected ? 'true' : undefined}
                  className={`w-full rounded-xl border px-3 py-2.5 text-start ${chat.id === selected ? 'border-[#9BD3AE] bg-[#EAF5EE]' : 'border-transparent hover:bg-[#F6F8F7]'}`}
                  onClick={() => setPicked(chat.id)}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[#0E2218]">{chat.name}</span>
                    <span className="shrink-0 text-xs text-[#4A5A52]">{chat.lastAt ? clock(chat.lastAt) : ''}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-[#4A5A52]">{chat.lastBody}</span>
                  {chat.ticket ? (
                    <span className={`mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold ${chipTone[chat.ticket.category] ?? 'bg-[#F1F4F2] text-[#0E2218]'}`}>
                      {ticketName(chat.ticket.number)} · {w(`desk.tk.cat.${chat.ticket.category}` as 'desk.tk.cat.OTHER').toLowerCase()}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          {page.pager}
        </section>
        {selected ? (
          <Conversation key={selected} id={selected} templates={inbox.data?.templates ?? []} canWrite={canWrite} agents={inbox.data?.agents ?? []} assigneeId={chats.find((chat) => chat.id === selected)?.ticket?.assigneeId ?? null} onChanged={() => void reloadInbox()} />
        ) : (
          <section className="col-span-2 flex items-center justify-center rounded-2xl border border-[#E2E9E5] bg-white text-sm text-[#4A5A52]">{w('desk.ib.pick')}</section>
        )}
      </div>
    </div>
  );
}

function Conversation({ id, templates, canWrite, agents, assigneeId, onChanged }: { id: string; templates: Template[]; canWrite: boolean; agents: { id: string; name: string }[]; assigneeId: string | null; onChanged: () => void }) {
  const { w, money, day, clock } = useWords();
  const { data: thread, error, reload } = useLoad<Thread>(`/support/conversations/${id}`);
  const { busy, error: actError, act } = useAct();
  const [reply, setReply] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateKey, setTemplateKey] = useState('');
  const [values, setValues] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [remedy, setRemedy] = useState<'credit' | 'reschedule' | null>(null);

  useEffect(() => {
    const timer = setInterval(() => void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const refresh = async (text = '') => {
    setNote(text);
    await reload();
    onChanged();
  };
  const sendText = async () => {
    if (await act('POST', `/support/conversations/${id}/reply`, { body: reply.trim() })) {
      setReply('');
      await refresh();
    }
  };
  const template = templates.find((row) => `${row.name}|${row.language}` === templateKey);
  const sendTemplate = async () => {
    if (!template) {
      return;
    }
    if (await act('POST', `/support/conversations/${id}/reply`, { templateName: template.name, language: template.language, variables: template.variables.map((_, index) => values[index] ?? '') })) {
      setTemplateKey('');
      setValues([]);
      setTemplatesOpen(false);
      await refresh();
    }
  };
  const handBack = async (path: 'return' | 'resolve') => {
    if (await act('POST', `/support/conversations/${id}/${path}`)) {
      await refresh(w(path === 'resolve' ? 'desk.ib.resolved' : 'desk.ib.returned'));
    }
  };

  if (!thread) {
    return (
      <section className="col-span-2 rounded-2xl border border-[#E2E9E5] bg-white p-5 text-sm text-[#4A5A52]">
        {error ? <Notice tone="danger">{error}</Notice> : '…'}
      </section>
    );
  }
  const openTicket = thread.tickets[0];
  const assignee = agents.find((agent) => agent.id === assigneeId)?.name;
  const firstName = thread.name.split(' ')[0] ?? thread.name;
  const templateMode = templatesOpen || !thread.windowOpen;

  return (
    <>
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[#E2E9E5] bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E9E5] px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#0E2218]">{thread.name}</h2>
            <p className="text-xs text-[#4A5A52]">
              {w(thread.windowOpen ? 'desk.ib.windowOpen' : 'desk.ib.windowClosed')}
              {openTicket ? ` · ${ticketName(openTicket.number)}` : ''}
            </p>
          </div>
          {canWrite ? (
            <div className="flex gap-2">
              {thread.handoff === 'HUMAN' ? (
                <button type="button" className={buttons.secondary} disabled={busy} onClick={() => void handBack('return')}>{w('desk.ib.returnBot')}</button>
              ) : null}
              <button type="button" className={buttons.primary} disabled={busy} onClick={() => void handBack('resolve')}>
                <Check className="size-4" aria-hidden="true" />
                {w('desk.ib.resolve')}
              </button>
            </div>
          ) : null}
        </header>
        <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#F6F8F7] p-4 text-sm" aria-live="polite">
          {thread.messages.map((message) => {
            const inbound = message.direction === 'INBOUND';
            return (
              <li key={message.id} className={`max-w-[80%] rounded-xl px-3 py-2 ${inbound ? 'bg-white text-[#0E2218]' : message.author ? 'ms-auto bg-[#DCF0E3] text-[#0E2218]' : 'ms-auto bg-[#E0E7FF] text-[#0E2218]'}`}>
                {inbound ? null : <span className={`mb-0.5 block text-xs font-semibold ${message.author ? 'text-[#0A6B32]' : 'text-[#3730A3]'}`}>{message.author ?? w('desk.ib.bot')}</span>}
                <MessageBody body={message.body} />
                <span className="mt-1 block text-end text-[11px] text-[#4A5A52]">{clock(message.at)}</span>
              </li>
            );
          })}
          {thread.handoff === 'HUMAN' ? (
            <li className="mx-auto w-fit rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E]">
              {w('desk.ib.handed')}
              {assignee ? ` · ${assignee}` : ''}
            </li>
          ) : null}
        </ol>
        {note ? <div className="px-4 pt-3"><Notice tone="success">{note}</Notice></div> : null}
        {actError ? <div className="px-4 pt-3"><Notice tone="danger">{actError}</Notice></div> : null}
        {canWrite ? (
          <footer className="space-y-2 border-t border-[#E2E9E5] p-3">
            {templateMode ? (
              <div className="space-y-2">
                <select className={control} aria-label={w('desk.ib.template')} value={templateKey} onChange={(event) => { setTemplateKey(event.target.value); setValues([]); }}>
                  <option value="">{w('desk.ib.template')}</option>
                  {templates.map((row) => (
                    <option key={`${row.name}|${row.language}`} value={`${row.name}|${row.language}`}>{row.name} · {row.language}</option>
                  ))}
                </select>
                {template?.body ? <p className="rounded-lg bg-[#F6F8F7] px-3 py-2 text-xs text-[#4A5A52]">{template.body}</p> : null}
                {template?.variables.map((name, index) => (
                  <input key={name + String(index)} className={control} aria-label={name || w('desk.ib.variable', { n: index + 1 })} placeholder={name || w('desk.ib.variable', { n: index + 1 })} value={values[index] ?? ''} onChange={(event) => setValues((current) => { const next = [...current]; next[index] = event.target.value; return next; })} />
                ))}
                <div className="flex justify-end gap-2">
                  {thread.windowOpen ? <button type="button" className={buttons.secondary} onClick={() => setTemplatesOpen(false)}>{w('desk.ib.close')}</button> : null}
                  <button type="button" className={buttons.primary} disabled={busy || !template} onClick={() => void sendTemplate()}>{w('desk.ib.sendTemplate')}</button>
                </div>
              </div>
            ) : (
              <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void sendText(); }}>
                <button type="button" className={buttons.secondary} onClick={() => setTemplatesOpen(true)}>
                  <FileText className="size-4" aria-hidden="true" />
                  {w('desk.ib.templates')}
                </button>
                <input className={control} aria-label={w('desk.ib.typeReply', { name: firstName })} placeholder={w('desk.ib.typeReply', { name: firstName })} maxLength={4096} value={reply} onChange={(event) => setReply(event.target.value)} />
                <button type="submit" className={buttons.primary} disabled={busy || !reply.trim()}>
                  <Send className="size-4" aria-hidden="true" />
                  {w('desk.ib.send')}
                </button>
              </form>
            )}
          </footer>
        ) : null}
      </section>
      <aside className="min-h-0 space-y-3 overflow-y-auto rounded-2xl border border-[#E2E9E5] bg-white p-4 text-sm">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-[#EAF5EE] text-sm font-semibold text-[#0A6B32]">{initialsOf(thread.name)}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#0E2218]">{thread.name}</p>
            <p className="text-xs text-[#4A5A52]">{thread.zone || '—'}</p>
          </div>
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4A5A52]">{w('desk.ib.subscription')}</p>
          {thread.plan ? (
            <>
              <p className="mt-1 font-semibold text-[#0E2218]">{w('desk.cust.plan', { qty: thread.plan.qty, unit: thread.plan.unit, slot: w(thread.plan.slot === 'EVENING' ? 'desk.cust.evening' : 'desk.cust.morning') })}</p>
              {thread.plan.pause ? <p className="text-xs text-[#4A5A52]">{w('desk.ib.paused', { from: day(thread.plan.pause.from), to: day(thread.plan.pause.to) })}</p> : null}
            </>
          ) : (
            <p className="mt-1 text-[#4A5A52]">{w('desk.ib.noPlan')}</p>
          )}
        </div>
        <div className="rounded-xl bg-[#F6F8F7] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4A5A52]">{w('desk.ib.balance')}</p>
          <p className={`mt-1 font-semibold ${thread.balance > 0 ? 'text-[#B45309]' : 'text-[#0E2218]'}`}>{thread.balance > 0 ? w('desk.ib.due', { amount: money(thread.balance) }) : w('desk.ib.clear')}</p>
          {thread.invoice?.pending ? <p className="text-xs text-[#4A5A52]">{w('desk.ib.proofPending', { invoice: `INV-${String(thread.invoice.number).padStart(4, '0')}` })}</p> : null}
        </div>
        {canWrite ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4A5A52]">{w('desk.ib.quick')}</p>
            <button type="button" className={`${buttons.secondary} w-full`} onClick={() => setRemedy('credit')}>{w('desk.ib.credit')}</button>
            <button type="button" className={`${buttons.secondary} w-full`} onClick={() => setRemedy('reschedule')}>{w('desk.ib.reschedule')}</button>
          </div>
        ) : null}
        <Link href={`/customers/${thread.customerId}`} className={`${buttons.link} block text-center`}>{w('desk.ib.profile')}</Link>
      </aside>
      {remedy ? <Remedy kind={remedy} customerId={thread.customerId} onClose={() => setRemedy(null)} onDone={() => void refresh(w('desk.ib.done'))} /> : null}
    </>
  );
}

function Remedy({ kind, customerId, onClose, onDone }: { kind: 'credit' | 'reschedule'; customerId: string; onClose: () => void; onDone: () => void }) {
  const { w, money, day } = useWords();
  const { data, error, reload } = useLoad<Missed[]>(`/support/customers/${customerId}/deliveries`);
  const { busy, error: actError, act } = useAct();
  const [dates, setDates] = useState<Record<string, string>>({});
  const tomorrow = isoDaysAgo(-1);
  // A pouch marked delivered can still be credited when the customer says it never came; only missed ones can be sent again.
  const rows = (data ?? []).filter((row) => kind === 'credit' || row.status !== 'DELIVERED');
  const run = async (row: Missed) => {
    const ok =
      kind === 'credit'
        ? await act('POST', `/support/deliveries/${row.id}/credit`)
        : await act('POST', `/support/deliveries/${row.id}/reschedule`, { date: dates[row.id] ?? tomorrow });
    if (ok) {
      await reload();
      onDone();
    }
  };
  return (
    <Dialog title={w(kind === 'credit' ? 'desk.ib.credit' : 'desk.ib.reschedule')} onClose={onClose} footer={<button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.ib.close')}</button>}>
      <p className="text-sm text-[#4A5A52]">{w(kind === 'credit' ? 'desk.ib.creditLead' : 'desk.ib.rescheduleLead')}</p>
      {error || actError ? <div className="mt-3"><Notice tone="danger">{error || actError}</Notice></div> : null}
      {data && rows.length === 0 ? <p className="mt-3 text-sm text-[#4A5A52]">{w('desk.ib.noMissed')}</p> : null}
      <ul className="mt-3 divide-y divide-[#E2E9E5]">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <span>
              <span className="font-semibold text-[#0E2218]">{day(row.date, true)}</span> · {row.qty} × {row.unit} · {w(`desk.ib.st.${row.status}`)}
            </span>
            {kind === 'credit' ? (
              <button type="button" className={buttons.secondary} disabled={busy} onClick={() => void run(row)}>{w('desk.ib.creditOne', { amount: money(row.amount) })}</button>
            ) : row.moved ? (
              <span className="text-xs text-[#4A5A52]">{w('desk.ib.moved')}</span>
            ) : (
              <span className="flex items-center gap-2">
                <input type="date" className={`${control} w-40`} aria-label={w('desk.ib.moveTo')} min={tomorrow} value={dates[row.id] ?? tomorrow} onChange={(event) => setDates((current) => ({ ...current, [row.id]: event.target.value }))} />
                <button type="button" className={buttons.secondary} disabled={busy} onClick={() => void run(row)}>{w('desk.ib.move')}</button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
